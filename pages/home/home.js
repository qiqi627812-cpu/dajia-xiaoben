const store = require('../../utils/store')
const GUIDE_KEY = 'dajiaxiaoben-guide-v1'
const guideSteps = [
  { title: '欢迎来到大家小本', copy: '把一家人的菜单、花销和备忘，轻轻松松放在一起。' },
  { title: '左边看分类，右边挑菜', copy: '点一下左侧分类，右边就会换成对应的菜，想吃的直接加进今晚菜单。' },
  { title: '家里的账和事，都不乱', copy: '花销可以记个人或平摊，备忘会按日期在首页提醒你。' }
]

Page({
  data: {
    orderedDishes: [],
    expenseTotal: '0.00',
    todoCount: 0,
    reminderMemos: [],
    todayText: '',
    showGuide: false,
    guideIndex: 0,
    guideSteps,
    guideStep: guideSteps[0],
    guideChecked: false,
    cloudConfigured: false,
    cloudConnected: false,
    familyCode: '',
    showFamily: false,
    joinCode: '',
    joiningFamily: false
  },

  onShow() {
    this.load()
    this.updateCloudStatus()
    store.refreshFromCloud().then(changed => {
      this.updateCloudStatus()
      if (changed) this.load()
    }).catch(error => console.error('首页同步失败', error))
  },

  load() {
    const state = store.getState()
    const orderedDishes = state.orderDishIds
      .map(id => state.dishes.find(dish => dish.id === id))
      .filter(Boolean)
    const today = store.today()
    const month = today.slice(0, 7)
    const expenseTotal = state.expenses.filter(item => item.date.startsWith(month)).reduce((sum, item) => sum + Number(item.amount || 0), 0)
    const todoCount = state.memos.filter(item => !item.done).length
    const reminderMemos = state.memos
      .filter(item => !item.done)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 3)
      .map(item => ({ ...item, ...this.memoDateStatus(item.date, today) }))
    const now = new Date()
    const shouldShowGuide = !this.data.guideChecked && !wx.getStorageSync(GUIDE_KEY)
    this.setData({
      orderedDishes,
      expenseTotal: expenseTotal.toFixed(2),
      todoCount,
      reminderMemos,
      todayText: `${now.getMonth() + 1}月${now.getDate()}日`,
      showGuide: this.data.showGuide || shouldShowGuide,
      guideChecked: true
    })
  },

  updateCloudStatus() {
    const status = store.getCloudStatus()
    this.setData({
      cloudConfigured: status.configured,
      cloudConnected: status.enabled,
      familyCode: status.familyCode || ''
    })
  },

  memoDateStatus(date, today) {
    const diff = Math.round((new Date(`${date}T00:00:00`) - new Date(`${today}T00:00:00`)) / 86400000)
    if (diff < 0) return { dateLabel: `晚了 ${Math.abs(diff)} 天`, statusTone: 'late' }
    if (diff === 0) return { dateLabel: '今天要记得', statusTone: 'today' }
    if (diff === 1) return { dateLabel: '明天', statusTone: 'soon' }
    return { dateLabel: `${diff} 天后`, statusTone: 'later' }
  },

  goMenu() { wx.switchTab({ url: '/pages/menu/menu' }) },
  goLedger() { wx.switchTab({ url: '/pages/ledger/ledger' }) },
  goMemo() { wx.switchTab({ url: '/pages/memo/memo' }) },

  openFamily() {
    this.updateCloudStatus()
    this.setData({ showFamily: true, joinCode: '' })
  },

  closeFamily() { this.setData({ showFamily: false }) },
  stopTap() {},
  inputJoinCode(event) { this.setData({ joinCode: event.detail.value.toUpperCase() }) },

  copyFamilyCode() {
    if (!this.data.familyCode) return
    wx.setClipboardData({ data: this.data.familyCode })
  },

  async joinFamily() {
    const code = this.data.joinCode.trim().toUpperCase()
    if (code.length !== 6) {
      wx.showToast({ title: '家庭码是 6 位哦', icon: 'none' })
      return
    }
    this.setData({ joiningFamily: true })
    wx.showLoading({ title: '正在回家' })
    try {
      await store.joinFamily(code)
      wx.hideLoading()
      this.setData({ showFamily: false, joiningFamily: false })
      this.updateCloudStatus()
      this.load()
      wx.showToast({ title: '已经加入这个家', icon: 'success' })
    } catch (error) {
      wx.hideLoading()
      this.setData({ joiningFamily: false })
      wx.showToast({ title: error.message || '没连上，再试一次吧', icon: 'none' })
    }
  },

  openGuide() {
    this.setData({ showGuide: true, guideIndex: 0, guideStep: guideSteps[0] })
  },

  nextGuide() {
    const nextIndex = this.data.guideIndex + 1
    if (nextIndex >= guideSteps.length) {
      wx.setStorageSync(GUIDE_KEY, true)
      this.setData({ showGuide: false })
      return
    }
    this.setData({ guideIndex: nextIndex, guideStep: guideSteps[nextIndex] })
  },

  skipGuide() {
    wx.setStorageSync(GUIDE_KEY, true)
    this.setData({ showGuide: false })
  }
})
