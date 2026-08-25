const store = require('../../utils/store')

const categories = ['买菜', '餐饮', '日用', '水电', '交通', '住房', '医疗', '教育', '娱乐', '人情', '其他']
const splitTypes = [
  { value: 'personal', label: '算在个人' },
  { value: 'shared', label: '大家平摊' }
]
const categoryTones = ['green', 'coral', 'blue', 'yellow', 'purple']
const emptyForm = () => ({ id: '', title: '', amount: '', category: '买菜', date: store.today(), owner: '我', splitType: 'personal', participantsText: '我、妈妈、爸爸', note: '' })

Page({
  data: {
    categories,
    splitTypeLabels: splitTypes.map(item => item.label),
    categoryIndex: 0,
    splitTypeIndex: 0,
    expenses: [],
    categoryChart: [],
    personChart: [],
    monthTotal: '0.00',
    todayTotal: '0.00',
    showEditor: false,
    isEditing: false,
    form: emptyForm()
  },

  onShow() {
    this.load()
    store.refreshFromCloud().then(changed => { if (changed) this.load() }).catch(error => console.error('账本同步失败', error))
  },

  load() {
    const state = store.getState()
    const today = store.today()
    const month = today.slice(0, 7)
    const monthExpenses = state.expenses.filter(item => item.date.startsWith(month))
    const expenses = state.expenses.map(item => ({
      ...item,
      amountText: Number(item.amount).toFixed(2),
      dateText: this.prettyDate(item.date, today),
      categoryMark: item.category.slice(0, 1),
      splitLabel: item.splitType === 'shared' ? `平摊 · ${(item.participants || []).join('、')}` : `个人 · ${item.owner || '我'}`
    }))
    const monthTotal = monthExpenses.reduce((sum, item) => sum + Number(item.amount || 0), 0)
    const todayTotal = state.expenses.filter(item => item.date === today).reduce((sum, item) => sum + Number(item.amount || 0), 0)
    this.setData({
      expenses,
      monthTotal: monthTotal.toFixed(2),
      todayTotal: todayTotal.toFixed(2),
      categoryChart: this.buildCategoryChart(monthExpenses, monthTotal),
      personChart: this.buildPersonChart(monthExpenses)
    })
  },

  buildCategoryChart(expenses, total) {
    const sums = {}
    expenses.forEach(item => { sums[item.category] = (sums[item.category] || 0) + Number(item.amount || 0) })
    const rows = Object.keys(sums).map((name, index) => ({ name, amount: sums[name], tone: categoryTones[index % categoryTones.length] })).sort((a, b) => b.amount - a.amount)
    const max = rows.length ? rows[0].amount : 1
    return rows.map(item => ({ ...item, amountText: item.amount.toFixed(2), shareText: total ? `${Math.round(item.amount / total * 100)}%` : '0%', percent: Math.max(8, Math.round(item.amount / max * 100)) }))
  },

  buildPersonChart(expenses) {
    const sums = {}
    expenses.forEach(item => {
      if (item.splitType === 'shared') {
        const people = item.participants && item.participants.length ? item.participants : ['全家']
        const share = Number(item.amount || 0) / people.length
        people.forEach(person => { sums[person] = (sums[person] || 0) + share })
      } else {
        const owner = item.owner || '我'
        sums[owner] = (sums[owner] || 0) + Number(item.amount || 0)
      }
    })
    const rows = Object.keys(sums).map((name, index) => ({ name, amount: sums[name], tone: categoryTones[index % categoryTones.length] })).sort((a, b) => b.amount - a.amount)
    const max = rows.length ? rows[0].amount : 1
    return rows.map(item => ({ ...item, amountText: item.amount.toFixed(2), percent: Math.max(8, Math.round(item.amount / max * 100)) }))
  },

  prettyDate(date, today) {
    if (date === today) return '今天'
    const parts = date.split('-')
    return `${Number(parts[1])}月${Number(parts[2])}日`
  },

  openAdd() {
    this.setData({ showEditor: true, isEditing: false, form: emptyForm(), categoryIndex: 0, splitTypeIndex: 0 })
  },

  openEdit(event) {
    const expense = this.data.expenses.find(item => item.id === event.currentTarget.dataset.id)
    if (!expense) return
    this.setData({
      showEditor: true,
      isEditing: true,
      categoryIndex: Math.max(0, categories.indexOf(expense.category)),
      splitTypeIndex: expense.splitType === 'shared' ? 1 : 0,
      form: { ...emptyForm(), ...expense, participantsText: (expense.participants || []).join('、') }
    })
  },

  closeEditor() { this.setData({ showEditor: false }) },
  stopTap() {},
  inputForm(event) { this.setData({ [`form.${event.currentTarget.dataset.field}`]: event.detail.value }) },
  chooseCategory(event) { const index = Number(event.detail.value); this.setData({ categoryIndex: index, 'form.category': categories[index] }) },
  chooseDate(event) { this.setData({ 'form.date': event.detail.value }) },
  chooseSplitType(event) { const index = Number(event.detail.value); this.setData({ splitTypeIndex: index, 'form.splitType': splitTypes[index].value }) },

  saveExpense() {
    const form = this.data.form
    const amount = Number(form.amount)
    if (!form.title.trim()) return wx.showToast({ title: '这笔钱花在哪儿了？', icon: 'none' })
    if (!amount || amount <= 0) return wx.showToast({ title: '金额好像没填对', icon: 'none' })
    if (form.splitType === 'personal' && !form.owner.trim()) return wx.showToast({ title: '写一下算在谁名下', icon: 'none' })
    const participants = form.participantsText.split(/[、,，\s]+/).map(item => item.trim()).filter(Boolean)
    if (form.splitType === 'shared' && !participants.length) return wx.showToast({ title: '写一下和谁平摊', icon: 'none' })
    const expense = { ...form, title: form.title.trim(), amount, owner: form.owner.trim() || '我', participants, note: form.note.trim() }
    if (this.data.isEditing) store.updateExpense(form.id, expense)
    else store.addExpense(expense)
    this.setData({ showEditor: false })
    wx.showToast({ title: this.data.isEditing ? '改好啦' : '记下来了', icon: 'success' })
    this.load()
  },

  deleteExpense() {
    const { id, title } = this.data.form
    wx.showModal({ title: `删掉“${title}”？`, content: '删掉以后就不算在花销里了。', confirmText: '删掉', confirmColor: '#B94C43', success: result => { if (result.confirm) { store.deleteExpense(id); this.setData({ showEditor: false }); this.load() } } })
  }
})
