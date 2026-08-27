const STORAGE_KEY = 'family-kitchen-state-v1'
const cloud = require('./cloud')

let cloudEnabled = false
let cloudInitPromise = Promise.resolve({ enabled: false, reason: 'not-started' })
let familyCode = ''
let familyContext = { familyId: '', families: [], members: [], currentMember: null }
let pendingCloudState = null
let cloudSaveTimer = null
let cloudSaveChain = Promise.resolve()
let lastCloudPullAt = 0

const defaultDishes = [
  { id: 'd1', name: '番茄炒蛋', category: '热菜', note: '酸酸甜甜，下饭刚好', ingredients: '番茄、鸡蛋、葱', imagePath: '', tone: 'yellow', custom: false },
  { id: 'd2', name: '可乐鸡翅', category: '热菜', note: '每次端上桌都最先吃完', ingredients: '鸡翅、可乐、姜', imagePath: '', tone: 'coral', custom: false },
  { id: 'd3', name: '清蒸鲈鱼', category: '热菜', note: '清清爽爽，配米饭很香', ingredients: '鲈鱼、姜、葱', imagePath: '', tone: 'blue', custom: false },
  { id: 'd4', name: '蒜蓉生菜', category: '热菜', note: '来点绿叶菜，吃着舒服', ingredients: '生菜、蒜', imagePath: '', tone: 'green', custom: false },
  { id: 'd5', name: '玉米排骨汤', category: '汤羹', note: '甜甜的，喝一碗暖暖胃', ingredients: '排骨、玉米、胡萝卜', imagePath: '', tone: 'yellow', custom: false },
  { id: 'd6', name: '土豆炖牛腩', category: '热菜', note: '汤汁拌饭特别香', ingredients: '牛腩、土豆、番茄', imagePath: '', tone: 'coral', custom: false },
  { id: 'd7', name: '香菇青菜', category: '热菜', note: '简单炒一炒就很好吃', ingredients: '青菜、香菇', imagePath: '', tone: 'green', custom: false },
  { id: 'd8', name: '紫菜蛋花汤', category: '汤羹', note: '熟悉的家常味道', ingredients: '紫菜、鸡蛋、葱', imagePath: '', tone: 'blue', custom: false },
  { id: 'd9', name: '牛奶小方', category: '甜品', note: '冰冰凉凉，饭后来一块', ingredients: '牛奶、玉米淀粉、椰蓉', imagePath: '', tone: 'blue', custom: false }
]

const defaultState = {
  dishes: defaultDishes,
  orderDate: '',
  orderDishIds: [],
  mealOrders: {
    breakfast: [],
    lunch: [],
    dinner: [],
    tea: [],
    late: []
  },
  familyName: '我们家',
  members: ['我'],
  localMemberName: '我',
  localMemberMood: 'calm',
  ledgerSettings: {
    settlementCurrency: 'CNY',
    currencyRates: { CNY: 1 },
    customCurrencies: []
  },
  expenses: [],
  memos: []
}

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function today() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function uid(prefix) {
  return `${prefix}${Date.now()}${Math.floor(Math.random() * 1000)}`
}

function normalizeState(raw) {
  const rawHasMealOrders = Boolean(raw && raw.mealOrders && typeof raw.mealOrders === 'object')
  const state = Object.assign(clone(defaultState), raw || {})
  state.dishes = Array.isArray(state.dishes) ? state.dishes : clone(defaultDishes)
  state.expenses = Array.isArray(state.expenses) ? state.expenses : []
  state.memos = Array.isArray(state.memos) ? state.memos : []
  state.members = Array.isArray(state.members) && state.members.length ? state.members : ['我']
  state.localMemberName = String(state.localMemberName || '我').trim().slice(0, 12) || '我'
  state.localMemberMood = ['happy', 'calm', 'tired', 'hungry', 'upset', 'sad'].includes(state.localMemberMood) ? state.localMemberMood : 'calm'
  state.familyName = String(state.familyName || '我们家').trim() || '我们家'
  state.ledgerSettings = {
    settlementCurrency: 'CNY',
    currencyRates: { CNY: 1 },
    customCurrencies: [],
    ...(state.ledgerSettings || {})
  }
  state.ledgerSettings.currencyRates = {
    CNY: 1,
    ...((state.ledgerSettings && state.ledgerSettings.currencyRates) || {})
  }
  state.orderDishIds = Array.isArray(state.orderDishIds) ? state.orderDishIds : []
  const emptyMealOrders = { breakfast: [], lunch: [], dinner: [], tea: [], late: [] }
  state.mealOrders = { ...emptyMealOrders, ...(rawHasMealOrders ? state.mealOrders : {}) }
  Object.keys(emptyMealOrders).forEach(key => {
    state.mealOrders[key] = Array.isArray(state.mealOrders[key]) ? state.mealOrders[key] : []
  })
  if (!rawHasMealOrders && state.orderDishIds.length) state.mealOrders.dinner = [...state.orderDishIds]
  const categoryMigration = {
    '家常菜': '热菜',
    '肉菜': '热菜',
    '素菜': '热菜',
    '汤': '汤羹',
    '早餐': '主食'
  }
  state.dishes = state.dishes.map(dish => ({
    ingredients: '',
    imagePath: '',
    ...dish,
    category: categoryMigration[dish.category] || dish.category || '其他'
  }))
  state.expenses = state.expenses.map(expense => ({
    owner: '我',
    splitType: 'personal',
    participants: [expense.owner || '我'],
    note: '',
    currency: 'CNY',
    exchangeRate: 1,
    ...expense,
    baseAmount: Number(expense.baseAmount || (Number(expense.amount || 0) * Number(expense.exchangeRate || 1)))
  }))
  state.memos = state.memos.map(memo => ({ author: '我', time: '09:00', repeat: 'none', reminder: 'none', ...memo }))
  if (state.orderDate !== today()) {
    state.orderDate = today()
    state.orderDishIds = []
    state.mealOrders = clone(emptyMealOrders)
  }
  state.orderDishIds = [...state.mealOrders.dinner]
  return state
}

function getState() {
  return normalizeState(wx.getStorageSync(STORAGE_KEY))
}

function saveState(state) {
  wx.setStorageSync(STORAGE_KEY, state)
  queueCloudSave(state)
  return state
}

function ensureState() {
  wx.setStorageSync(STORAGE_KEY, getState())
}

function setLocalState(state) {
  wx.setStorageSync(STORAGE_KEY, normalizeState(state))
}

function applyCloudResponse(response) {
  if (!response) return response
  familyCode = response.code || familyCode
  const nextState = normalizeState(response.state || getState())
  if (Array.isArray(response.members) && response.members.length) nextState.members = response.members.map(item => item.name)
  if (response.currentMember) {
    nextState.localMemberName = response.currentMember.name || nextState.localMemberName
    nextState.localMemberMood = response.currentMember.mood || nextState.localMemberMood
  }
  setLocalState(nextState)
  familyContext = {
    familyId: response.familyId || familyContext.familyId,
    families: Array.isArray(response.families) ? response.families : familyContext.families,
    members: Array.isArray(response.members) ? response.members : familyContext.members,
    currentMember: response.currentMember || familyContext.currentMember
  }
  if (familyContext.families.length) {
    familyContext.families = familyContext.families.map(item => item.active ? { ...item, name: nextState.familyName } : item)
  }
  return response
}

function initCloud() {
  cloudInitPromise = cloud.init().then(async result => {
    if (!result.enabled) return result
    const response = await cloud.loadState(getState())
    cloudEnabled = true
    applyCloudResponse(response)
    lastCloudPullAt = Date.now()
    return { enabled: true, changed: true, code: familyCode }
  }).catch(error => {
    console.error('云同步初始化失败', error)
    return { enabled: false, reason: 'failed', message: error.message }
  })
  return cloudInitPromise
}

function cloudReady() {
  return cloudInitPromise
}

async function refreshFromCloud(force = false) {
  const status = await cloudInitPromise
  if (!status.enabled) return false
  await flushCloud()
  if (!force && Date.now() - lastCloudPullAt < 1500) return false
  const response = await cloud.loadState()
  applyCloudResponse(response)
  lastCloudPullAt = Date.now()
  return true
}

function queueCloudSave(state) {
  if (!cloudEnabled) return
  pendingCloudState = clone(state)
  if (cloudSaveTimer) clearTimeout(cloudSaveTimer)
  cloudSaveTimer = setTimeout(() => {
    cloudSaveTimer = null
    pushPendingState()
  }, 180)
}

function pushPendingState() {
  if (!cloudEnabled || !pendingCloudState) return cloudSaveChain
  const state = pendingCloudState
  pendingCloudState = null
  cloudSaveChain = cloudSaveChain
    .catch(() => {})
    .then(() => cloud.saveState(state))
    .then(response => {
      applyCloudResponse(response)
      return response
    })
    .catch(error => {
      pendingCloudState = pendingCloudState || state
      console.error('云端保存失败', error)
      throw error
    })
  return cloudSaveChain
}

function flushCloud() {
  if (cloudSaveTimer) {
    clearTimeout(cloudSaveTimer)
    cloudSaveTimer = null
  }
  return pushPendingState()
}

function getCloudStatus() {
  return {
    configured: cloud.hasEnvironment(),
    enabled: cloudEnabled,
    familyCode,
    familyId: familyContext.familyId,
    familyCount: familyContext.families.length
  }
}

function getFamilyContext() {
  if (cloudEnabled && familyContext.currentMember) return clone(familyContext)
  const state = getState()
  const me = { id: 'local-me', name: state.localMemberName, mood: state.localMemberMood, role: 'owner', isMe: true }
  return {
    familyId: 'local',
    families: [{ id: 'local', code: '', name: state.familyName, role: 'owner', active: true }],
    members: [me],
    currentMember: me
  }
}

async function joinFamily(code, memberName) {
  const status = await cloudInitPromise
  if (!status.enabled) throw new Error('云环境还没有连接好')
  await flushCloud()
  const response = await cloud.joinFamily(code, memberName)
  applyCloudResponse(response)
  lastCloudPullAt = Date.now()
  return response
}

async function createFamily(familyName, memberName) {
  const status = await cloudInitPromise
  if (!status.enabled) throw new Error('云环境还没有连接好')
  await flushCloud()
  const initialState = normalizeState({ ...clone(defaultState), familyName, localMemberName: memberName, localMemberMood: 'calm' })
  const response = await cloud.createFamily(familyName, memberName, initialState)
  applyCloudResponse(response)
  lastCloudPullAt = Date.now()
  return response
}

async function switchFamily(familyId) {
  await flushCloud()
  const response = await cloud.switchFamily(familyId)
  applyCloudResponse(response)
  lastCloudPullAt = Date.now()
  return response
}

async function updateMemberProfile(memberName, mood) {
  const status = await cloudInitPromise
  if (!status.enabled) {
    update(state => { state.localMemberName = memberName; state.localMemberMood = mood; state.members = [memberName] })
    return getFamilyContext()
  }
  const response = await cloud.updateMemberProfile(memberName, mood)
  applyCloudResponse(response)
  return response
}

async function setMemberRole(memberId, role) {
  const response = await cloud.setMemberRole(memberId, role)
  applyCloudResponse(response)
  return response
}

async function removeMember(memberId) {
  const response = await cloud.removeMember(memberId)
  applyCloudResponse(response)
  return response
}

async function leaveFamily() {
  await flushCloud()
  const current = getState()
  const initialState = normalizeState({
    ...clone(defaultState),
    familyName: '我的家',
    localMemberName: current.localMemberName,
    localMemberMood: current.localMemberMood
  })
  const response = await cloud.leaveFamily(initialState)
  applyCloudResponse(response)
  return response
}

async function uploadDishImage(filePath) {
  await cloudInitPromise
  if (!cloudEnabled) return filePath
  return cloud.uploadDishImage(filePath)
}

function update(mutator) {
  const state = getState()
  mutator(state)
  return saveState(state)
}

function toggleDish(id, mealKey = 'dinner') {
  return update(state => {
    const validMealKey = Object.prototype.hasOwnProperty.call(state.mealOrders, mealKey) ? mealKey : 'dinner'
    const selected = state.mealOrders[validMealKey]
    const index = selected.indexOf(id)
    if (index >= 0) selected.splice(index, 1)
    else selected.push(id)
    state.orderDishIds = [...state.mealOrders.dinner]
  })
}

function addDish(dish) {
  return update(state => {
    state.dishes.unshift({
      id: uid('d'),
      name: dish.name,
      category: dish.category,
      note: dish.note || '咱家新添的一道菜',
      ingredients: dish.ingredients || '',
      imagePath: dish.imagePath || '',
      tone: dish.tone || 'yellow',
      custom: true
    })
  })
}

function updateDish(id, dish) {
  return update(state => {
    const index = state.dishes.findIndex(item => item.id === id)
    if (index >= 0) state.dishes[index] = { ...state.dishes[index], ...dish, id }
  })
}

function deleteDish(id) {
  return update(state => {
    state.dishes = state.dishes.filter(item => item.id !== id)
    state.orderDishIds = state.orderDishIds.filter(item => item !== id)
    Object.keys(state.mealOrders).forEach(key => {
      state.mealOrders[key] = state.mealOrders[key].filter(item => item !== id)
    })
  })
}

function addExpense(expense) {
  return update(state => {
    const exchangeRate = Number(expense.exchangeRate || 1)
    state.expenses.unshift({
      id: uid('e'),
      title: expense.title,
      amount: Number(expense.amount),
      category: expense.category,
      date: expense.date,
      owner: expense.owner || '我',
      splitType: expense.splitType || 'personal',
      participants: expense.participants || [expense.owner || '我'],
      note: expense.note || '',
      currency: expense.currency || 'CNY',
      exchangeRate,
      baseAmount: Number(expense.amount) * exchangeRate
    })
  })
}

function updateExpense(id, expense) {
  return update(state => {
    const index = state.expenses.findIndex(item => item.id === id)
    if (index >= 0) {
      const amount = Number(expense.amount)
      const exchangeRate = Number(expense.exchangeRate || 1)
      state.expenses[index] = { ...state.expenses[index], ...expense, id, amount, exchangeRate, baseAmount: amount * exchangeRate }
    }
  })
}

function deleteExpense(id) {
  return update(state => {
    state.expenses = state.expenses.filter(item => item.id !== id)
  })
}

function addMemo(memo) {
  return update(state => {
    state.memos.unshift({
      id: uid('m'),
      title: memo.title,
      date: memo.date,
      time: memo.time || '09:00',
      repeat: memo.repeat || 'none',
      reminder: memo.reminder || 'none',
      author: memo.author || '我',
      done: false
    })
  })
}

function updateMemo(id, memo) {
  return update(state => {
    const index = state.memos.findIndex(item => item.id === id)
    if (index >= 0) state.memos[index] = { ...state.memos[index], ...memo, id }
  })
}

function updateFamilySettings(settings) {
  return update(state => {
    if (settings.familyName !== undefined) state.familyName = String(settings.familyName).trim() || '我们家'
  })
}

function updateLedgerSettings(settings) {
  return update(state => {
    state.ledgerSettings = {
      ...state.ledgerSettings,
      ...settings,
      currencyRates: {
        ...(state.ledgerSettings.currencyRates || {}),
        ...((settings && settings.currencyRates) || {}),
        CNY: 1
      },
      customCurrencies: Array.isArray(settings && settings.customCurrencies)
        ? settings.customCurrencies
        : (state.ledgerSettings.customCurrencies || [])
    }
  })
}

function toggleMemo(id) {
  return update(state => {
    const memo = state.memos.find(item => item.id === id)
    if (!memo) return
    if (!memo.done && memo.repeat && memo.repeat !== 'none') {
      const next = new Date(`${memo.date}T00:00:00`)
      if (memo.repeat === 'daily') next.setDate(next.getDate() + 1)
      if (memo.repeat === 'weekly') next.setDate(next.getDate() + 7)
      if (memo.repeat === 'monthly') next.setMonth(next.getMonth() + 1)
      if (memo.repeat === 'yearly') next.setFullYear(next.getFullYear() + 1)
      memo.date = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`
      return
    }
    memo.done = !memo.done
  })
}

function deleteMemo(id) {
  return update(state => {
    state.memos = state.memos.filter(item => item.id !== id)
  })
}

module.exports = {
  today,
  getState,
  ensureState,
  initCloud,
  cloudReady,
  refreshFromCloud,
  flushCloud,
  getCloudStatus,
  getFamilyContext,
  joinFamily,
  createFamily,
  switchFamily,
  updateMemberProfile,
  setMemberRole,
  removeMember,
  leaveFamily,
  uploadDishImage,
  toggleDish,
  addDish,
  updateDish,
  deleteDish,
  addExpense,
  updateExpense,
  deleteExpense,
  addMemo,
  updateMemo,
  toggleMemo,
  deleteMemo,
  updateFamilySettings,
  updateLedgerSettings
}
