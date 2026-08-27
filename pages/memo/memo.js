const store = require('../../utils/store')

const repeatOptions = [
  { value: 'none', label: '不重复' },
  { value: 'daily', label: '每天' },
  { value: 'weekly', label: '每周' },
  { value: 'monthly', label: '每月' },
  { value: 'yearly', label: '每年' }
]
const reminderOptions = [
  { value: 'none', label: '不提醒', minutes: 0 },
  { value: 'ontime', label: '到点提醒', minutes: 0 },
  { value: 'day1', label: '提前 1 天', minutes: 1440 },
  { value: 'day3', label: '提前 3 天', minutes: 4320 },
  { value: 'week1', label: '提前 1 周', minutes: 10080 }
]
const emptyForm = () => ({ id: '', title: '', date: store.today(), time: '09:00', repeat: 'none', reminder: 'none', author: '我' })

Page({
  data: {
    pending: [], completed: [], weekDays: [], overdueCount: 0, completedLabel: '', showCompleted: false,
    calendarPermissionDenied: false,
    showAdd: false, isEditing: false,
    repeatLabels: repeatOptions.map(item => item.label),
    reminderLabels: reminderOptions.map(item => item.label),
    repeatIndex: 0, reminderIndex: 0, form: emptyForm()
  },

  onShow() {
    this.load()
    this.refreshCalendarPermission()
    store.refreshFromCloud().then(changed => { if (changed) this.load() }).catch(error => console.error('备忘同步失败', error))
  },

  load() {
    const state = store.getState()
    const today = store.today()
    const todayStart = new Date(`${today}T00:00:00`).getTime()
    const decorate = item => {
      const itemStart = new Date(`${item.date}T00:00:00`).getTime()
      const isOverdue = !item.done && item.date < today
      const overdueDays = isOverdue ? Math.max(1, Math.round((todayStart - itemStart) / 86400000)) : 0
      return {
        ...item,
        isOverdue,
        overdueLabel: isOverdue ? `已过期 ${overdueDays} 天` : '',
        dateText: this.prettyDate(item.date, today),
        repeatLabel: (repeatOptions.find(option => option.value === item.repeat) || repeatOptions[0]).label,
        reminderLabel: (reminderOptions.find(option => option.value === item.reminder) || reminderOptions[0]).label
      }
    }
    const sorter = (a, b) => `${a.date} ${a.time || '09:00'}`.localeCompare(`${b.date} ${b.time || '09:00'}`)
    const pending = state.memos.filter(item => !item.done).map(decorate).sort(sorter)
    const completed = state.memos.filter(item => item.done).map(decorate).sort(sorter)
    this.setData({ pending, completed, overdueCount: pending.filter(item => item.isOverdue).length, weekDays: this.buildWeekDays(state.memos, today), completedLabel: `看看已经做完的（${completed.length}）` })
  },

  buildWeekDays(memos, today) {
    const current = new Date(`${today}T00:00:00`)
    const monday = new Date(current)
    monday.setDate(monday.getDate() - (monday.getDay() || 7) + 1)
    return ['一', '二', '三', '四', '五', '六', '日'].map((name, index) => {
      const date = new Date(monday)
      date.setDate(monday.getDate() + index)
      const dateText = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
      return { name, day: date.getDate(), date: dateText, isToday: dateText === today, count: memos.filter(item => !item.done && item.date === dateText).length }
    })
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
    const memo = store.getState().memos.find(item => item.id === event.currentTarget.dataset.id)
    store.toggleMemo(event.currentTarget.dataset.id)
    wx.vibrateShort({ type: 'light' })
    if (memo && !memo.done && memo.repeat && memo.repeat !== 'none') wx.showToast({ title: '已安排到下一次', icon: 'success' })
    this.load()
  },

  openAdd() { this.setData({ showAdd: true, isEditing: false, repeatIndex: 0, reminderIndex: 0, form: emptyForm() }) },
  openEdit(event) {
    const memo = store.getState().memos.find(item => item.id === event.currentTarget.dataset.id)
    if (!memo) return
    const form = { ...emptyForm(), ...memo }
    this.setData({ showAdd: true, isEditing: true, repeatIndex: Math.max(0, repeatOptions.findIndex(item => item.value === form.repeat)), reminderIndex: Math.max(0, reminderOptions.findIndex(item => item.value === form.reminder)), form })
  },
  closeAdd() { this.setData({ showAdd: false }) },
  stopTap() {},
  toggleCompleted() { this.setData({ showCompleted: !this.data.showCompleted }) },

  refreshCalendarPermission() {
    if (typeof wx.getAppAuthorizeSetting !== 'function') return
    try {
      const setting = wx.getAppAuthorizeSetting()
      this.setData({ calendarPermissionDenied: setting.phoneCalendarAuthorized === 'denied' })
    } catch (error) {
      console.warn('读取日历权限失败', error)
    }
  },

  isCalendarPermissionError(error) {
    const message = String(error && error.errMsg || '').toLowerCase()
    return message.includes('auth deny') || message.includes('permission denied') || message.includes('authorize denied')
  },

  openCalendarPermission() {
    const afterOpen = () => wx.showToast({ title: '开启后，再点一次加入提醒', icon: 'none' })
    const openMiniProgramSetting = () => {
      if (typeof wx.openSetting !== 'function') return wx.showToast({ title: '请在手机设置里开启微信的日历权限', icon: 'none' })
      wx.openSetting({ success: afterOpen, fail: () => wx.showToast({ title: '请在手机设置里开启微信的日历权限', icon: 'none' }) })
    }
    if (typeof wx.openAppAuthorizeSetting === 'function') wx.openAppAuthorizeSetting({ success: afterOpen, fail: openMiniProgramSetting })
    else openMiniProgramSetting()
  },

  addToCalendar(event) {
    const memo = store.getState().memos.find(item => item.id === event.currentTarget.dataset.id)
    if (!memo) return
    if (typeof wx.addPhoneCalendar !== 'function') return wx.showToast({ title: '当前微信版本暂不支持', icon: 'none' })
    if (this.data.calendarPermissionDenied) return this.openCalendarPermission()
    const reminder = reminderOptions.find(item => item.value === memo.reminder) || reminderOptions[0]
    const dueAt = new Date(`${memo.date}T${memo.time || '09:00'}:00`).getTime()
    const reminderAt = dueAt - reminder.minutes * 60000
    wx.addPhoneCalendar({
      title: memo.title, startTime: Math.floor(reminderAt / 1000), allDay: false, alarm: true,
      description: `${memo.repeat && memo.repeat !== 'none' ? `${(repeatOptions.find(item => item.value === memo.repeat) || repeatOptions[0]).label} · ` : ''}来自大家小本`,
      success: () => wx.showToast({ title: '已经加到手机提醒', icon: 'success' }),
      fail: error => {
        if (!this.isCalendarPermissionError(error)) return wx.showToast({ title: '没加成功，再试一次吧', icon: 'none' })
        this.setData({ calendarPermissionDenied: true })
        wx.showModal({
          title: '需要日历权限',
          content: '之前拒绝过也没关系，可以去设置里重新开启。',
          confirmText: '去设置',
          confirmColor: '#E96D8B',
          success: result => { if (result.confirm) this.openCalendarPermission() }
        })
      }
    })
  },

  inputTitle(event) { this.setData({ 'form.title': event.detail.value }) },
  inputAuthor(event) { this.setData({ 'form.author': event.detail.value }) },
  chooseDate(event) { this.setData({ 'form.date': event.detail.value }) },
  chooseTime(event) { this.setData({ 'form.time': event.detail.value }) },
  chooseRepeat(event) { const index = Number(event.detail.value); this.setData({ repeatIndex: index, 'form.repeat': repeatOptions[index].value }) },
  chooseReminder(event) { const index = Number(event.detail.value); this.setData({ reminderIndex: index, 'form.reminder': reminderOptions[index].value }) },

  saveMemo() {
    const form = this.data.form
    if (!form.title.trim()) return wx.showToast({ title: '想提醒家里什么？', icon: 'none' })
    if (!form.author.trim()) return wx.showToast({ title: '写一下是谁添加的', icon: 'none' })
    const memo = { ...form, title: form.title.trim(), author: form.author.trim() }
    if (this.data.isEditing) store.updateMemo(form.id, memo)
    else store.addMemo(memo)
    this.setData({ showAdd: false })
    wx.showToast({ title: this.data.isEditing ? '改好啦' : '记住啦', icon: 'success' })
    this.load()
  },

  deleteMemo(event) {
    const { id, title } = event.currentTarget.dataset
    wx.showModal({ title: `删掉“${title}”？`, content: '确定不需要这条提醒了吗？', confirmText: '删掉', confirmColor: '#B94C43', success: result => { if (result.confirm) { store.deleteMemo(id); this.load() } } })
  }
})
