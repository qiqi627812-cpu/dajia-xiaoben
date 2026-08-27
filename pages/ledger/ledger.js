const store = require('../../utils/store')

const categories = ['买菜', '餐饮', '日用', '水电', '交通', '住房', '医疗', '教育', '娱乐', '人情', '其他']
const splitTypes = [
  { value: 'personal', label: '算在个人' },
  { value: 'shared', label: '大家平摊' }
]
const defaultCurrencies = [
  { code: 'CNY', name: '人民币', label: '人民币 CNY', symbol: '¥' },
  { code: 'HKD', name: '港币', label: '港币 HKD', symbol: 'HK$' },
  { code: 'USD', name: '美元', label: '美元 USD', symbol: '$' },
  { code: 'EUR', name: '欧元', label: '欧元 EUR', symbol: '€' },
  { code: 'JPY', name: '日元', label: '日元 JPY', symbol: 'JP¥' }
]
const chartColors = ['#ee8fa5', '#f1c96f', '#91c3a7', '#9fc8e6', '#c3afe4']
const categoryTones = ['green', 'coral', 'blue', 'yellow', 'purple']
const categoryIconMap = {
  '买菜': 'grocery',
  '餐饮': 'dining',
  '日用': 'daily',
  '水电': 'utilities',
  '交通': 'transport',
  '住房': 'housing',
  '医疗': 'medical',
  '教育': 'education',
  '娱乐': 'entertainment',
  '人情': 'social',
  '其他': 'other'
}
const emptyForm = (owner = '我', participants = [owner]) => ({ id: '', title: '', amount: '', category: '买菜', date: store.today(), owner, splitType: 'personal', participants, participantsText: participants.join('、'), note: '', currency: 'CNY', exchangeRate: '1' })

function currencyInfo(code, currencies = defaultCurrencies) {
  return currencies.find(item => item.code === code) || currencies[0]
}

Page({
  data: {
    categories,
    splitTypeLabels: splitTypes.map(item => item.label),
    currencies: defaultCurrencies,
    currencyLabels: defaultCurrencies.map(item => item.label),
    categoryIndex: 0,
    splitTypeIndex: 0,
    expenseCurrencyIndex: 0,
    settlementCurrencyIndex: 0,
    settlementCurrency: 'CNY',
    settlementCurrencyLabel: '人民币 CNY',
    settlementSymbol: '¥',
    expenses: [],
    categoryChart: [],
    personChart: [],
    pieGradient: '',
    monthTotal: '0.00',
    todayTotal: '0.00',
    showEditor: false,
    showRateEditor: false,
    isEditing: false,
    form: emptyForm(),
    memberChoices: [],
    rateForm: { settlementCurrency: 'CNY' },
    currencyRows: [],
    newCurrency: { code: '', name: '', symbol: '', rate: '' }
  },

  onShow() {
    this.load()
    store.refreshFromCloud().then(changed => { if (changed) this.load() }).catch(error => console.error('账本同步失败', error))
  },

  load() {
    const state = store.getState()
    const today = store.today()
    const month = today.slice(0, 7)
    const settings = state.ledgerSettings || { settlementCurrency: 'CNY', currencyRates: { CNY: 1 } }
    const currencies = [...defaultCurrencies, ...(settings.customCurrencies || []).filter(custom => !defaultCurrencies.some(item => item.code === custom.code))]
    const settlement = currencyInfo(settings.settlementCurrency, currencies)
    const settlementRate = Number((settings.currencyRates || {})[settlement.code] || 1)
    const convert = baseAmount => Number(baseAmount || 0) / settlementRate
    const monthExpenses = state.expenses.filter(item => item.date.startsWith(month))
    const expenses = state.expenses.map(item => {
      const original = currencyInfo(item.currency, currencies)
      const baseAmount = Number(item.baseAmount || (Number(item.amount || 0) * Number(item.exchangeRate || 1)))
      const settledAmount = convert(baseAmount)
      return {
        ...item,
        amountText: Number(item.amount).toFixed(2),
        moneyText: `${original.symbol}${Number(item.amount).toFixed(2)}`,
        settledText: original.code === settlement.code ? '' : `折合 ${settlement.symbol}${settledAmount.toFixed(2)}`,
        dateText: this.prettyDate(item.date, today),
        categoryIcon: categoryIconMap[item.category] || 'other',
        splitLabel: item.splitType === 'shared' ? `平摊 · ${(item.participants || []).join('、')}` : `个人 · ${item.owner || '我'}`
      }
    })
    const monthBaseTotal = monthExpenses.reduce((sum, item) => sum + Number(item.baseAmount || (Number(item.amount || 0) * Number(item.exchangeRate || 1))), 0)
    const todayBaseTotal = state.expenses.filter(item => item.date === today).reduce((sum, item) => sum + Number(item.baseAmount || (Number(item.amount || 0) * Number(item.exchangeRate || 1))), 0)
    const categoryChart = this.buildCategoryChart(monthExpenses, convert)
    this.setData({
      expenses,
      currencies,
      currencyLabels: currencies.map(item => item.label || `${item.name} ${item.code}`),
      settlementCurrency: settlement.code,
      settlementCurrencyLabel: settlement.label,
      settlementCurrencyIndex: Math.max(0, currencies.findIndex(item => item.code === settlement.code)),
      settlementSymbol: settlement.symbol,
      monthTotal: convert(monthBaseTotal).toFixed(2),
      todayTotal: convert(todayBaseTotal).toFixed(2),
      categoryChart: categoryChart.rows,
      pieGradient: categoryChart.gradient,
      personChart: this.buildPersonChart(monthExpenses, convert)
    })
  },

  buildCategoryChart(expenses, convert) {
    const sums = {}
    expenses.forEach(item => {
      const baseAmount = Number(item.baseAmount || (Number(item.amount || 0) * Number(item.exchangeRate || 1)))
      sums[item.category] = (sums[item.category] || 0) + baseAmount
    })
    let rows = Object.keys(sums).map(name => ({ name, amount: convert(sums[name]) })).sort((a, b) => b.amount - a.amount)
    if (rows.length > 5) {
      const rest = rows.slice(4).reduce((sum, item) => sum + item.amount, 0)
      rows = [...rows.slice(0, 4), { name: '其他', amount: rest }]
    }
    const total = rows.reduce((sum, item) => sum + item.amount, 0)
    let cursor = 0
    rows = rows.map((item, index) => {
      const share = total ? item.amount / total * 100 : 0
      const start = cursor
      cursor += share
      return { ...item, color: chartColors[index], amountText: item.amount.toFixed(2), shareText: `${Math.round(share)}%`, start, end: cursor }
    })
    const gradient = rows.length ? `conic-gradient(${rows.map(item => `${item.color} ${item.start.toFixed(2)}% ${item.end.toFixed(2)}%`).join(', ')})` : ''
    return { rows, gradient }
  },

  buildPersonChart(expenses, convert) {
    const sums = {}
    expenses.forEach(item => {
      const baseAmount = Number(item.baseAmount || (Number(item.amount || 0) * Number(item.exchangeRate || 1)))
      if (item.splitType === 'shared') {
        const people = item.participants && item.participants.length ? item.participants : ['全家']
        const share = baseAmount / people.length
        people.forEach(person => { sums[person] = (sums[person] || 0) + share })
      } else {
        const owner = item.owner || '我'
        sums[owner] = (sums[owner] || 0) + baseAmount
      }
    })
    const rows = Object.keys(sums).map((name, index) => ({ name, amount: convert(sums[name]), tone: categoryTones[index % categoryTones.length] })).sort((a, b) => b.amount - a.amount)
    const max = rows.length ? rows[0].amount : 1
    return rows.map(item => ({ ...item, amountText: item.amount.toFixed(2), percent: Math.max(8, Math.round(item.amount / max * 100)) }))
  },

  prettyDate(date, today) {
    if (date === today) return '今天'
    const parts = date.split('-')
    return `${Number(parts[1])}月${Number(parts[2])}日`
  },

  buildMemberChoices(owner, participants = []) {
    const context = store.getFamilyContext()
    const baseMembers = context.members && context.members.length ? context.members : [context.currentMember || { id: 'local-me', name: '我', mood: 'calm' }]
    return baseMembers.map((member, index) => ({
      id: member.id || `member-${index}`,
      name: member.name || '我',
      moodIcon: `/assets/moods/${['happy', 'calm', 'tired', 'hungry', 'upset', 'sad'].includes(member.mood) ? member.mood : 'calm'}.png`,
      selectedOwner: (member.name || '我') === owner,
      selectedShared: participants.includes(member.name || '我')
    }))
  },

  openAdd() {
    const cnyIndex = Math.max(0, this.data.currencies.findIndex(item => item.code === 'CNY'))
    const context = store.getFamilyContext()
    const owner = context.currentMember && context.currentMember.name || '我'
    const participants = (context.members || []).map(member => member.name).filter(Boolean)
    const form = emptyForm(owner, participants.length ? participants : [owner])
    this.setData({ showEditor: true, isEditing: false, form, memberChoices: this.buildMemberChoices(form.owner, form.participants), categoryIndex: 0, splitTypeIndex: 0, expenseCurrencyIndex: cnyIndex })
  },

  openEdit(event) {
    const expense = this.data.expenses.find(item => item.id === event.currentTarget.dataset.id)
    if (!expense) return
    const context = store.getFamilyContext()
    const memberNames = (context.members || []).map(member => member.name).filter(Boolean)
    const fallbackOwner = context.currentMember && context.currentMember.name || memberNames[0] || '我'
    const owner = memberNames.includes(expense.owner) ? expense.owner : fallbackOwner
    let participants = (expense.participants || []).filter(name => memberNames.includes(name))
    if (expense.splitType === 'shared' && !participants.length) participants = memberNames.length ? memberNames : [fallbackOwner]
    const form = { ...emptyForm(), ...expense, owner, participants, participantsText: participants.join('、'), exchangeRate: String(expense.exchangeRate || 1) }
    this.setData({
      showEditor: true,
      isEditing: true,
      categoryIndex: Math.max(0, categories.indexOf(expense.category)),
      splitTypeIndex: expense.splitType === 'shared' ? 1 : 0,
      expenseCurrencyIndex: Math.max(0, this.data.currencies.findIndex(item => item.code === (expense.currency || 'CNY'))),
      form,
      memberChoices: this.buildMemberChoices(form.owner, participants)
    })
  },

  closeEditor() { this.setData({ showEditor: false }) },
  stopTap() {},
  inputForm(event) { this.setData({ [`form.${event.currentTarget.dataset.field}`]: event.detail.value }) },
  chooseCategory(event) { const index = Number(event.detail.value); this.setData({ categoryIndex: index, 'form.category': categories[index] }) },
  chooseDate(event) { this.setData({ 'form.date': event.detail.value }) },
  chooseSplitType(event) {
    const index = Number(event.detail.value)
    const updates = { splitTypeIndex: index, 'form.splitType': splitTypes[index].value }
    if (splitTypes[index].value === 'shared' && !this.data.memberChoices.some(item => item.selectedShared)) {
      const memberChoices = this.data.memberChoices.map(item => ({ ...item, selectedShared: true }))
      updates.memberChoices = memberChoices
      updates['form.participants'] = memberChoices.map(item => item.name)
      updates['form.participantsText'] = memberChoices.map(item => item.name).join('、')
    }
    this.setData(updates)
  },
  chooseOwner(event) {
    const index = Number(event.currentTarget.dataset.index)
    const chosen = this.data.memberChoices[index]
    if (!chosen) return
    this.setData({
      'form.owner': chosen.name,
      memberChoices: this.data.memberChoices.map((item, itemIndex) => ({ ...item, selectedOwner: itemIndex === index }))
    })
  },
  toggleParticipant(event) {
    const index = Number(event.currentTarget.dataset.index)
    const memberChoices = this.data.memberChoices.map((item, itemIndex) => itemIndex === index ? { ...item, selectedShared: !item.selectedShared } : item)
    const participants = memberChoices.filter(item => item.selectedShared).map(item => item.name)
    this.setData({ memberChoices, 'form.participants': participants, 'form.participantsText': participants.join('、') })
  },
  chooseExpenseCurrency(event) {
    const index = Number(event.detail.value)
    const currency = this.data.currencies[index]
    const rates = store.getState().ledgerSettings.currencyRates || { CNY: 1 }
    this.setData({ expenseCurrencyIndex: index, 'form.currency': currency.code, 'form.exchangeRate': currency.code === 'CNY' ? '1' : String(rates[currency.code] || '') })
  },

  openRateEditor() {
    const settings = store.getState().ledgerSettings || { settlementCurrency: 'CNY', currencyRates: { CNY: 1 } }
    const code = settings.settlementCurrency || 'CNY'
    const currencyRows = this.data.currencies.map(item => ({ ...item, rate: String((settings.currencyRates || {})[item.code] || (item.code === 'CNY' ? 1 : '')) }))
    this.setData({
      showRateEditor: true,
      settlementCurrencyIndex: Math.max(0, this.data.currencies.findIndex(item => item.code === code)),
      rateForm: { settlementCurrency: code },
      currencyRows,
      newCurrency: { code: '', name: '', symbol: '', rate: '' }
    })
  },
  closeRateEditor() { this.setData({ showRateEditor: false }) },
  chooseSettlementCurrency(event) {
    const rawIndex = event.currentTarget.dataset.index
    const index = Number(rawIndex === undefined ? event.detail.value : rawIndex)
    const currency = this.data.currencyRows[index] || this.data.currencies[index]
    if (!currency) return
    this.setData({ settlementCurrencyIndex: index, 'rateForm.settlementCurrency': currency.code })
  },
  inputCurrencyRate(event) { this.setData({ [`currencyRows[${event.currentTarget.dataset.index}].rate`]: event.detail.value }) },
  inputNewCurrency(event) { this.setData({ [`newCurrency.${event.currentTarget.dataset.field}`]: event.detail.value }) },
  addCustomCurrency() {
    const form = this.data.newCurrency
    const code = form.code.trim().toUpperCase()
    const rate = Number(form.rate)
    if (!/^[A-Z0-9]{2,8}$/.test(code)) return wx.showToast({ title: '币种代码请填 2-8 位字母或数字', icon: 'none' })
    if (!form.name.trim() || !form.symbol.trim()) return wx.showToast({ title: '请填写币种名称和符号', icon: 'none' })
    if (!rate || rate <= 0) return wx.showToast({ title: '请填写兑人民币汇率', icon: 'none' })
    if (this.data.currencyRows.some(item => item.code === code)) return wx.showToast({ title: '这个币种已经有了', icon: 'none' })
    const item = { code, name: form.name.trim(), label: `${form.name.trim()} ${code}`, symbol: form.symbol.trim(), rate: String(rate), custom: true }
    const currencyRows = [...this.data.currencyRows, item]
    const currencies = currencyRows.map(({ rate: ignoredRate, ...currency }) => currency)
    this.setData({ currencyRows, currencies, currencyLabels: currencies.map(currency => currency.label), newCurrency: { code: '', name: '', symbol: '', rate: '' } })
  },
  saveLedgerSettings() {
    const { settlementCurrency } = this.data.rateForm
    const usedCodes = new Set(['CNY', settlementCurrency, ...store.getState().expenses.map(item => item.currency || 'CNY')])
    const invalid = this.data.currencyRows.find(item => usedCodes.has(item.code) && (!Number(item.rate) || Number(item.rate) <= 0))
    if (invalid) return wx.showToast({ title: `请填写${invalid.code}的正确汇率`, icon: 'none' })
    const currencyRates = {}
    this.data.currencyRows.forEach(item => {
      const rate = item.code === 'CNY' ? 1 : Number(item.rate)
      if (rate > 0) currencyRates[item.code] = rate
    })
    const customCurrencies = this.data.currencyRows.filter(item => item.custom || !defaultCurrencies.some(base => base.code === item.code)).map(({ rate: ignoredRate, ...item }) => item)
    store.updateLedgerSettings({ settlementCurrency, currencyRates, customCurrencies })
    this.setData({ showRateEditor: false })
    this.load()
    wx.showToast({ title: '结算币种改好啦', icon: 'success' })
  },

  saveExpense() {
    const form = this.data.form
    const amount = Number(form.amount)
    const exchangeRate = form.currency === 'CNY' ? 1 : Number(form.exchangeRate)
    if (!form.title.trim()) return wx.showToast({ title: '这笔钱花在哪儿了？', icon: 'none' })
    if (!amount || amount <= 0) return wx.showToast({ title: '金额好像没填对', icon: 'none' })
    if (!exchangeRate || exchangeRate <= 0) return wx.showToast({ title: '外币汇率好像没填对', icon: 'none' })
    if (form.splitType === 'personal' && !String(form.owner || '').trim()) return wx.showToast({ title: '选择算在谁名下', icon: 'none' })
    const participants = Array.isArray(form.participants) ? form.participants.filter(Boolean) : []
    if (form.splitType === 'shared' && !participants.length) return wx.showToast({ title: '至少选择一位家庭成员', icon: 'none' })
    const expense = { ...form, title: form.title.trim(), amount, exchangeRate, owner: String(form.owner || '我').trim(), participants, note: form.note.trim() }
    if (this.data.isEditing) store.updateExpense(form.id, expense)
    else store.addExpense(expense)
    if (form.currency !== 'CNY') store.updateLedgerSettings({ currencyRates: { [form.currency]: exchangeRate } })
    this.setData({ showEditor: false })
    wx.showToast({ title: this.data.isEditing ? '改好啦' : '记下来了', icon: 'success' })
    this.load()
  },

  deleteExpense() {
    const { id, title } = this.data.form
    wx.showModal({ title: `删掉“${title}”？`, content: '删掉以后就不算在花销里了。', confirmText: '删掉', confirmColor: '#B94C43', success: result => { if (result.confirm) { store.deleteExpense(id); this.setData({ showEditor: false }); this.load() } } })
  }
})
