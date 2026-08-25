const store = require('../../utils/store')

Page({
  data: {
    pending: [],
    completed: [],
    completedLabel: '',
    showCompleted: false,
    showAdd: false,
    form: { title: '', date: '' }
  },

  onShow() {
    this.load()
    store.refreshFromCloud().then(changed => { if (changed) this.load() }).catch(error => console.error('备忘同步失败', error))
  },

  load() {
    const state = store.getState()
    const today = store.today()
    const decorate = item => ({ ...item, dateText: this.prettyDate(item.date, today) })
    const pending = state.memos.filter(item => !item.done).map(decorate)
    const completed = state.memos.filter(item => item.done).map(decorate)
    this.setData({ pending, completed, completedLabel: `看看已经做完的（${completed.length}）` })
  },

  prettyDate(date, today) {
    if (date === today) return '今天'
    const tomorrow = new Date(`${today}T00:00:00`)
    tomorrow.setDate(tomorrow.getDate() + 1)
    const tomorrowText = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`
    if (date === tomorrowText) return '明天'
    const parts = date.split('-')
    return `${Number(parts[1])}月${Number(parts[2])}日`
  },

  toggleMemo(event) {
    store.toggleMemo(event.currentTarget.dataset.id)
    wx.vibrateShort({ type: 'light' })
    this.load()
  },

  openAdd() { this.setData({ showAdd: true, form: { title: '', date: store.today() } }) },
  closeAdd() { this.setData({ showAdd: false }) },
  stopTap() {},
  toggleCompleted() { this.setData({ showCompleted: !this.data.showCompleted }) },

  addToCalendar(event) {
    const { title, date } = event.currentTarget.dataset
    if (typeof wx.addPhoneCalendar !== 'function') {
      wx.showToast({ title: '当前微信版本暂不支持', icon: 'none' })
      return
    }
    const startTime = Math.floor(new Date(`${date}T09:00:00`).getTime() / 1000)
    wx.addPhoneCalendar({
      title,
      startTime,
      allDay: true,
      alarm: true,
      description: '来自大家小本',
      success: () => wx.showToast({ title: '已经加到手机日历', icon: 'success' }),
      fail: error => {
        const denied = String(error.errMsg || '').includes('auth deny')
        wx.showToast({ title: denied ? '需要允许访问日历' : '没加成功，再试一次吧', icon: 'none' })
      }
    })
  },

  inputTitle(event) { this.setData({ 'form.title': event.detail.value }) },
  chooseDate(event) { this.setData({ 'form.date': event.detail.value }) },

  saveMemo() {
    const form = this.data.form
    if (!form.title.trim()) {
      wx.showToast({ title: '想提醒家里什么？', icon: 'none' })
      return
    }
    store.addMemo({ ...form, title: form.title.trim() })
    this.setData({ showAdd: false })
    wx.showToast({ title: '记住啦', icon: 'success' })
    this.load()
  },

  deleteMemo(event) {
    const { id, title } = event.currentTarget.dataset
    wx.showModal({
      title: `删掉“${title}”？`,
      content: '确定不需要这条提醒了吗？',
      confirmText: '删掉',
      confirmColor: '#B94C43',
      success: result => {
        if (result.confirm) {
          store.deleteMemo(id)
          this.load()
        }
      }
    })
  }
})
