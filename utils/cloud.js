const config = require('../config/cloud')

let initialized = false

function hasEnvironment() {
  return Boolean(config.envId && typeof wx.cloud !== 'undefined')
}

function init() {
  if (!hasEnvironment()) {
    return Promise.resolve({ enabled: false, reason: config.envId ? 'unsupported' : 'env-missing' })
  }
  if (!initialized) {
    wx.cloud.init({ env: config.envId, traceUser: true })
    initialized = true
  }
  return Promise.resolve({ enabled: true })
}

async function call(action, data = {}) {
  await init()
  if (!initialized) throw new Error('云环境还没有配置')
  const result = await wx.cloud.callFunction({
    name: 'familyData',
    data: { action, ...data }
  })
  const payload = result.result || {}
  if (!payload.ok) throw new Error(payload.message || '云端暂时没有回应')
  return payload
}

function loadState(initialState) {
  return call('load', initialState ? { initialState } : {})
}

function saveState(state) {
  return call('save', { state })
}

function joinFamily(code, memberName) {
  return call('join', { code, memberName })
}

function createFamily(familyName, memberName, initialState) {
  return call('create', { familyName, memberName, initialState })
}

function switchFamily(familyId) {
  return call('switch', { familyId })
}

function updateMemberProfile(memberName, mood) {
  return call('updateProfile', { memberName, mood })
}

function setMemberRole(memberId, role) {
  return call('setRole', { memberId, role })
}

function removeMember(memberId) {
  return call('removeMember', { memberId })
}

function leaveFamily(initialState) {
  return call('leave', { initialState })
}

async function uploadDishImage(filePath) {
  if (!filePath || filePath.startsWith('cloud://')) return filePath
  await init()
  if (!initialized) return filePath
  const suffixMatch = filePath.match(/\.([a-zA-Z0-9]+)(?:\?|$)/)
  const suffix = suffixMatch ? suffixMatch[1].toLowerCase() : 'jpg'
  const cloudPath = `dish-images/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${suffix}`
  const result = await wx.cloud.uploadFile({ cloudPath, filePath })
  return result.fileID
}

module.exports = {
  hasEnvironment,
  init,
  loadState,
  saveState,
  joinFamily,
  createFamily,
  switchFamily,
  updateMemberProfile,
  setMemberRole,
  removeMember,
  leaveFamily,
  uploadDishImage
}
