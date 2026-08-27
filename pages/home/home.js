const store = require('../../utils/store')

const currencyMeta = {
  CNY: { label: '人民币', symbol: '¥' }, HKD: { label: '港币', symbol: 'HK$' }, USD: { label: '美元', symbol: '$' },
  EUR: { label: '欧元', symbol: '€' }, JPY: { label: '日元', symbol: 'JP¥' }
}
const mealTypes = [
  { key: 'breakfast', label: '早餐' }, { key: 'lunch', label: '午餐' }, { key: 'dinner', label: '晚餐' },
  { key: 'tea', label: '下午茶' }, { key: 'late', label: '夜宵' }
]
const moodOptions = [
  { key: 'happy', label: '开心', icon: '/assets/moods/happy.png' },
  { key: 'calm', label: '平静', icon: '/assets/moods/calm.png' },
  { key: 'tired', label: '有点累', icon: '/assets/moods/tired.png' },
  { key: 'hungry', label: '饿啦', icon: '/assets/moods/hungry.png' },
  { key: 'upset', label: '生气', icon: '/assets/moods/upset.png' },
  { key: 'sad', label: '难过', icon: '/assets/moods/sad.png' }
]
const moodMap = moodOptions.reduce((result, item) => ({ ...result, [item.key]: item }), {})
const roleLabels = { owner: '创建者', admin: '管理员', member: '成员' }
const GUIDE_KEY = 'dajiaxiaoben-guide-v4'
const guideSteps = [
  { target: 'mood', selector: '#guide-mood', position: 'below-head', title: '先来打个招呼', copy: '点“改心情”，家人就能看到你今天的状态。' },
  { target: 'menu', selector: '#guide-menu', position: 'bottom', title: '今天想吃什么？', copy: '从这里去菜单，按早餐、午餐或晚餐点菜。' },
  { target: 'memo', selector: '#guide-memo', position: 'bottom', title: '别忘的事放这里', copy: '一周安排会直接显示，点“备忘”就能添加提醒。' },
  { target: 'ledger', selector: '#guide-ledger', position: 'bottom', title: '花销也记得清楚', copy: '点这里记账，多种货币也能统一换算。' },
  { target: 'family', selector: '#guide-family', position: 'bottom', arrow: 'down', title: '最后是家庭管理', copy: '从这里邀请家人、切换家庭和设置管理员。' }
]

Page({
  data: {
    mealSections: [], orderedCount: 0, expenseTotal: '0.00', todoCount: 0, reminderMemos: [], weekDays: [], todayText: '', todayWeekText: '',
    familyName: '我们家', familyNameDraft: '', latestExpenseText: '还没有记账', settlementCurrencyLabel: '人民币', settlementSymbol: '¥',
    showGuide: false, guideIndex: 0, guideSteps, guideStep: guideSteps[0], guideChecked: false,
    cloudConfigured: false, cloudConnected: false, familyCode: '', showFamily: false,
    familyList: [], familyMembers: [], currentMember: null, currentRole: 'member',
    memberNameDraft: '', selectedMood: 'calm', moodOptions,
    joinCode: '', joiningFamily: false, newFamilyName: '', creatingFamily: false, familyBusy: false
  },

  onShow() {
    this.load()
    this.updateCloudStatus()
    store.refreshFromCloud().then(changed => {
      this.updateCloudStatus()
      if (changed) this.load()
    }).catch(error => console.error('首页同步失败', error))
  },

  decorateFamilyContext() {
    const context = store.getFamilyContext()
    const currentRole = (context.currentMember && context.currentMember.role) || 'member'
    const members = (context.members || []).map(member => ({
      ...member,
      moodIcon: (moodMap[member.mood] || moodMap.calm).icon,
      moodLabel: (moodMap[member.mood] || moodMap.calm).label,
      roleLabel: roleLabels[member.role] || '成员',
      canChangeRole: currentRole === 'owner' && !member.isMe && member.role !== 'owner',
      canRemove: !member.isMe && member.role !== 'owner' && (currentRole === 'owner' || (currentRole === 'admin' && member.role === 'member'))
    }))
    return { ...context, currentRole, members }
  },

  load() {
    const state = store.getState()
    const family = this.decorateFamilyContext()
    const decorateDish = dish => ({ ...dish, displayNote: dish.ingredients ? `原料：${dish.ingredients}` : (dish.note || '家里常吃的一道菜') })
    const mealSections = mealTypes.map(meal => ({
      ...meal, dishes: (state.mealOrders[meal.key] || []).map(id => state.dishes.find(dish => dish.id === id)).filter(Boolean).map(decorateDish)
    })).filter(meal => meal.dishes.length)
    const orderedCount = mealSections.reduce((sum, meal) => sum + meal.dishes.length, 0)
    const today = store.today()
    const month = today.slice(0, 7)
    const settings = state.ledgerSettings || { settlementCurrency: 'CNY', currencyRates: { CNY: 1 } }
    const settlementCode = settings.settlementCurrency || 'CNY'
    const settlement = (settings.customCurrencies || []).find(item => item.code === settlementCode) || currencyMeta[settlementCode] || currencyMeta.CNY
    const settlementRate = Number((settings.currencyRates || {})[settlementCode] || 1)
    const expenseBaseTotal = state.expenses.filter(item => item.date.startsWith(month)).reduce((sum, item) => sum + Number(item.baseAmount || (Number(item.amount || 0) * Number(item.exchangeRate || 1))), 0)
    const todoCount = state.memos.filter(item => !item.done).length
    const reminderMemos = state.memos.filter(item => !item.done).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3).map(item => ({ ...item, ...this.memoDateStatus(item.date, today) }))
    const now = new Date()
    const shouldShowGuide = !this.data.guideChecked && !wx.getStorageSync(GUIDE_KEY)
    this.setData({
      mealSections, orderedCount, expenseTotal: (expenseBaseTotal / settlementRate).toFixed(2), todoCount, reminderMemos,
      weekDays: this.buildWeekDays(state.memos, today), familyName: state.familyName,
      familyList: family.families || [], familyMembers: family.members, currentMember: family.currentMember, currentRole: family.currentRole,
      settlementCurrencyLabel: settlement.label, settlementSymbol: settlement.symbol,
      latestExpenseText: state.expenses.length ? `${state.expenses[0].title} · ${settlement.symbol}${(Number(state.expenses[0].baseAmount || state.expenses[0].amount || 0) / settlementRate).toFixed(2)}` : '还没有记账',
      todayText: `${now.getMonth() + 1}.${now.getDate()}`,
      todayWeekText: `星期${['日', '一', '二', '三', '四', '五', '六'][now.getDay()]}`,
      showGuide: this.data.showGuide || shouldShowGuide, guideChecked: true
    })
  },

  buildWeekDays(memos, today) {
    const current = new Date(`${today}T00:00:00`)
    const monday = new Date(current)
    const day = monday.getDay() || 7
    monday.setDate(monday.getDate() - day + 1)
    return ['一', '二', '三', '四', '五', '六', '日'].map((name, index) => {
      const date = new Date(monday)
      date.setDate(monday.getDate() + index)
      const dateText = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
      return { name, day: date.getDate(), date: dateText, isToday: dateText === today, count: memos.filter(item => !item.done && item.date === dateText).length }
    })
  },

  memoDateStatus(date, today) {
    const diff = Math.round((new Date(`${date}T00:00:00`) - new Date(`${today}T00:00:00`)) / 86400000)
    if (diff < 0) return { dateLabel: `晚了 ${Math.abs(diff)} 天`, statusTone: 'late' }
    if (diff === 0) return { dateLabel: '今天要记得', statusTone: 'today' }
    if (diff === 1) return { dateLabel: '明天', statusTone: 'soon' }
    return { dateLabel: `${diff} 天后`, statusTone: 'later' }
  },

  updateCloudStatus() {
    const status = store.getCloudStatus()
    this.setData({ cloudConfigured: status.configured, cloudConnected: status.enabled, familyCode: status.familyCode || '' })
  },

  goMenu() { wx.switchTab({ url: '/pages/menu/menu' }) },
  goLedger() { wx.switchTab({ url: '/pages/ledger/ledger' }) },
  goMemo() { wx.switchTab({ url: '/pages/memo/memo' }) },
  goMood() { wx.navigateTo({ url: '/pages/mood/mood' }) },
  goFamily() { wx.navigateTo({ url: '/pages/family/family' }) },
  stopTap() {},

  openFamily() {
    this.goFamily()
  },
  closeFamily() { if (!this.data.familyBusy) this.setData({ showFamily: false }) },
  inputJoinCode(event) { this.setData({ joinCode: event.detail.value.toUpperCase() }) },
  inputFamilyName(event) { this.setData({ familyNameDraft: event.detail.value }) },
  inputMemberName(event) { this.setData({ memberNameDraft: event.detail.value }) },
  inputNewFamilyName(event) { this.setData({ newFamilyName: event.detail.value }) },
  chooseMood(event) { this.setData({ selectedMood: event.currentTarget.dataset.mood }) },

  async saveProfile() {
    const name = this.data.memberNameDraft.trim()
    if (!name) return wx.showToast({ title: '先写下你的名字吧', icon: 'none' })
    this.setData({ familyBusy: true })
    try {
      await store.updateMemberProfile(name, this.data.selectedMood)
      this.load()
      wx.showToast({ title: '已经更新啦', icon: 'success' })
    } catch (error) {
      wx.showToast({ title: error.message || '没保存上，再试一次', icon: 'none' })
    } finally { this.setData({ familyBusy: false }) }
  },

  saveFamilyName() {
    const familyName = this.data.familyNameDraft.trim()
    if (!familyName) return wx.showToast({ title: '先写一个家庭名称吧', icon: 'none' })
    store.updateFamilySettings({ familyName })
    this.setData({ familyName })
    store.flushCloud().then(() => this.load()).catch(() => wx.showToast({ title: '已存在手机里，稍后再同步', icon: 'none' }))
    wx.showToast({ title: '家庭名称改好啦', icon: 'success' })
  },

  copyFamilyCode() { if (this.data.familyCode) wx.setClipboardData({ data: this.data.familyCode }) },

  async joinFamily() {
    const code = this.data.joinCode.trim().toUpperCase()
    const name = this.data.memberNameDraft.trim()
    if (!name) return wx.showToast({ title: '加入前先写下你的名字', icon: 'none' })
    if (code.length !== 6) return wx.showToast({ title: '家庭码是 6 位哦', icon: 'none' })
    this.setData({ joiningFamily: true, familyBusy: true })
    wx.showLoading({ title: '正在加入' })
    try {
      await store.joinFamily(code, name)
      wx.hideLoading(); this.updateCloudStatus(); this.load()
      this.setData({ joinCode: '' })
      wx.showToast({ title: '已经加入这个家', icon: 'success' })
    } catch (error) {
      wx.hideLoading(); wx.showToast({ title: error.message || '没连上，再试一次吧', icon: 'none' })
    } finally { this.setData({ joiningFamily: false, familyBusy: false }) }
  },

  async createFamily() {
    const familyName = this.data.newFamilyName.trim()
    const memberName = this.data.memberNameDraft.trim()
    if (!familyName) return wx.showToast({ title: '给新家起个名字吧', icon: 'none' })
    if (!memberName) return wx.showToast({ title: '先写下你的名字', icon: 'none' })
    this.setData({ creatingFamily: true, familyBusy: true })
    try {
      await store.createFamily(familyName, memberName)
      this.updateCloudStatus(); this.load(); this.setData({ newFamilyName: '', familyNameDraft: familyName })
      wx.showToast({ title: '新家建好啦', icon: 'success' })
    } catch (error) { wx.showToast({ title: error.message || '没建好，再试一次', icon: 'none' })
    } finally { this.setData({ creatingFamily: false, familyBusy: false }) }
  },

  async switchFamily(event) {
    const familyId = event.currentTarget.dataset.id
    if (!familyId || familyId === store.getFamilyContext().familyId) return
    this.setData({ familyBusy: true })
    wx.showLoading({ title: '正在切换' })
    try {
      await store.switchFamily(familyId)
      wx.hideLoading(); this.updateCloudStatus(); this.load()
      const state = store.getState(); const current = store.getFamilyContext().currentMember
      this.setData({ familyNameDraft: state.familyName, memberNameDraft: current.name, selectedMood: current.mood })
    } catch (error) { wx.hideLoading(); wx.showToast({ title: error.message || '切换失败', icon: 'none' })
    } finally { this.setData({ familyBusy: false }) }
  },

  changeMemberRole(event) {
    const { id, role, name } = event.currentTarget.dataset
    const nextRole = role === 'admin' ? 'member' : 'admin'
    wx.showModal({
      title: nextRole === 'admin' ? `把${name}设为管理员？` : `取消${name}的管理员？`,
      content: nextRole === 'admin' ? '管理员可以移除普通成员，也可以管理这个家的内容。' : '取消后，对方仍然是家庭成员。',
      confirmText: nextRole === 'admin' ? '设为管理员' : '取消权限',
      success: async result => {
        if (!result.confirm) return
        try { await store.setMemberRole(id, nextRole); this.load(); wx.showToast({ title: '权限改好啦', icon: 'success' }) }
        catch (error) { wx.showToast({ title: error.message || '没有改成功', icon: 'none' }) }
      }
    })
  },

  removeMember(event) {
    const { id, name } = event.currentTarget.dataset
    wx.showModal({
      title: `移除${name}？`, content: '对方会离开这个家庭，但在其他家庭里的内容不会受影响。', confirmText: '确认移除', confirmColor: '#D95F75',
      success: async result => {
        if (!result.confirm) return
        try { await store.removeMember(id); this.load(); wx.showToast({ title: '已经移除', icon: 'success' }) }
        catch (error) { wx.showToast({ title: error.message || '没有移除成功', icon: 'none' }) }
      }
    })
  },

  leaveFamily() {
    wx.showModal({
      title: '退出这个家庭？', content: '退出后，这个家庭的菜单、账本和备忘将不再显示。', confirmText: '确认退出', confirmColor: '#D95F75',
      success: async result => {
        if (!result.confirm) return
        try { await store.leaveFamily(); this.updateCloudStatus(); this.load(); this.setData({ showFamily: false }); wx.showToast({ title: '已经退出', icon: 'success' }) }
        catch (error) { wx.showToast({ title: error.message || '没有退出成功', icon: 'none' }) }
      }
    })
  },

  openGuide() {
    this.setData({ showGuide: true, guideIndex: 0, guideStep: guideSteps[0] }, () => this.scrollGuideTarget())
  },
  scrollGuideTarget() {
    const step = this.data.guideStep
    if (!step || !step.selector || step.target === 'mood') return wx.pageScrollTo({ scrollTop: 0, duration: 240 })
    wx.pageScrollTo({ selector: step.selector, offsetTop: -150, duration: 280 })
  },
  nextGuide() {
    const nextIndex = this.data.guideIndex + 1
    if (nextIndex >= guideSteps.length) { wx.setStorageSync(GUIDE_KEY, true); this.setData({ showGuide: false }); return }
    this.setData({ guideIndex: nextIndex, guideStep: guideSteps[nextIndex] }, () => this.scrollGuideTarget())
  },
  previousGuide() {
    const previousIndex = Math.max(0, this.data.guideIndex - 1)
    this.setData({ guideIndex: previousIndex, guideStep: guideSteps[previousIndex] }, () => this.scrollGuideTarget())
  },
  skipGuide() { wx.setStorageSync(GUIDE_KEY, true); this.setData({ showGuide: false }) }
})
