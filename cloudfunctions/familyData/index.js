const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const collection = db.collection('family_data')

function cleanCode(value) {
  return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
}

function cleanName(value, fallback = '我') {
  return String(value || '').trim().slice(0, 12) || fallback
}

function cleanMood(value) {
  return ['happy', 'calm', 'tired', 'hungry', 'upset', 'sad'].includes(value) ? value : 'calm'
}

function makeCode() {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  let code = ''
  for (let index = 0; index < 6; index += 1) code += chars[Math.floor(Math.random() * chars.length)]
  return code
}

async function getDocument(id) {
  try {
    const result = await collection.doc(id).get()
    return result.data || null
  } catch (error) {
    return null
  }
}

function familyIdsFor(member) {
  if (!member) return []
  const ids = Array.isArray(member.familyIds) ? member.familyIds : (member.familyId ? [member.familyId] : [])
  return [...new Set(ids.filter(Boolean))]
}

async function saveMember(openid, member, patch = {}) {
  const now = db.serverDate()
  const combined = { ...(member || {}), ...patch }
  const data = {
    type: 'member',
    familyIds: familyIdsFor(combined),
    activeFamilyId: combined.activeFamilyId || familyIdsFor(combined)[0] || '',
    profileName: cleanName(combined.profileName),
    joinedAt: combined.joinedAt || now,
    updatedAt: now
  }
  delete data.familyId
  delete data._id
  await collection.doc(`member_${openid}`).set({ data })
  return data
}

async function ensureFamilyMember(familyId, family, openid, name) {
  const members = Array.isArray(family.members) ? [...family.members] : []
  const index = members.findIndex(item => item.openid === openid)
  const role = family.createdBy === openid ? 'owner' : 'member'
  if (index < 0) members.push({ openid, name: cleanName(name), mood: 'calm', role, joinedAt: Date.now() })
  else {
    members[index] = { ...members[index], name: cleanName(members[index].name || name), mood: cleanMood(members[index].mood), role: members[index].role || role }
    if (family.createdBy === openid) members[index].role = 'owner'
  }
  await collection.doc(familyId).update({ data: { members, updatedAt: db.serverDate() } })
  return { ...family, members }
}

async function createFamily(openid, initialState, memberName, existingMember, requestedFamilyName) {
  let code = makeCode()
  let familyId = `family_${code}`
  while (await getDocument(familyId)) {
    code = makeCode()
    familyId = `family_${code}`
  }
  const now = db.serverDate()
  const state = { ...(initialState || {}) }
  if (requestedFamilyName) state.familyName = cleanName(requestedFamilyName, '我们的家')
  const name = cleanName(memberName || (existingMember && existingMember.profileName))
  const family = {
    type: 'family', code, state, createdBy: openid,
    members: [{ openid, name, mood: 'calm', role: 'owner', joinedAt: Date.now() }],
    createdAt: now, updatedAt: now
  }
  await collection.doc(familyId).set({ data: family })
  const ids = [...new Set([...familyIdsFor(existingMember), familyId])]
  await saveMember(openid, { ...(existingMember || {}), familyIds: ids, activeFamilyId: familyId, profileName: name })
  return { id: familyId, ...family }
}

async function loadFamilies(ids) {
  const result = []
  for (const id of ids) {
    const family = await getDocument(id)
    if (family && family.type === 'family') result.push({ id, ...family })
  }
  return result
}

function publicContext(openid, member, activeFamily, families) {
  const activeMembers = (activeFamily.members || []).map(item => ({
    id: item.openid, name: cleanName(item.name), mood: cleanMood(item.mood),
    role: item.role || (item.openid === activeFamily.createdBy ? 'owner' : 'member'), isMe: item.openid === openid
  }))
  const currentMember = activeMembers.find(item => item.isMe) || { id: openid, name: cleanName(member.profileName), mood: 'calm', role: 'member', isMe: true }
  return {
    ok: true, code: activeFamily.code, familyId: activeFamily.id, state: activeFamily.state || {}, currentMember, members: activeMembers,
    families: families.map(family => {
      const mine = (family.members || []).find(item => item.openid === openid)
      return { id: family.id, code: family.code, name: cleanName(family.state && family.state.familyName, '我们的家'), role: mine ? mine.role : 'member', active: family.id === activeFamily.id }
    })
  }
}

async function contextFor(openid, member, initialState) {
  let currentMemberDoc = member || await getDocument(`member_${openid}`)
  let families = await loadFamilies(familyIdsFor(currentMemberDoc))
  if (!families.length) {
    const firstName = (currentMemberDoc && currentMemberDoc.profileName) || (initialState && initialState.localMemberName)
    const created = await createFamily(openid, initialState, firstName, currentMemberDoc)
    currentMemberDoc = await getDocument(`member_${openid}`)
    families = [created]
  }
  let activeFamily = families.find(item => item.id === currentMemberDoc.activeFamilyId) || families[0]
  activeFamily = await ensureFamilyMember(activeFamily.id, activeFamily, openid, currentMemberDoc.profileName)
  families = families.map(item => item.id === activeFamily.id ? activeFamily : item)
  const validIds = families.map(item => item.id)
  currentMemberDoc = await saveMember(openid, { ...currentMemberDoc, familyIds: validIds, activeFamilyId: activeFamily.id })
  return publicContext(openid, currentMemberDoc, activeFamily, families)
}

function roleFor(family, openid) {
  const member = (family.members || []).find(item => item.openid === openid)
  return member ? member.role : ''
}

exports.main = async event => {
  try {
    const { OPENID } = cloud.getWXContext()
    if (!OPENID) return { ok: false, message: '没有取得微信身份，请重新进入小程序' }
    const action = event.action || 'load'
    let member = await getDocument(`member_${OPENID}`)

    if (action === 'create') {
      await createFamily(OPENID, event.initialState, event.memberName, member, event.familyName)
      return contextFor(OPENID, await getDocument(`member_${OPENID}`))
    }
    if (action === 'join') {
      const code = cleanCode(event.code)
      if (code.length !== 6) return { ok: false, message: '家庭码是 6 位字母或数字' }
      const familyId = `family_${code}`
      const family = await getDocument(familyId)
      if (!family || family.type !== 'family') return { ok: false, message: '没有找到这个家庭码' }
      const name = cleanName(event.memberName || (member && member.profileName))
      await ensureFamilyMember(familyId, family, OPENID, name)
      const ids = [...new Set([...familyIdsFor(member), familyId])]
      member = await saveMember(OPENID, { ...(member || {}), familyIds: ids, activeFamilyId: familyId, profileName: name })
      return contextFor(OPENID, member)
    }
    if (action === 'switch') {
      const familyId = String(event.familyId || '')
      if (!familyIdsFor(member).includes(familyId)) return { ok: false, message: '你还没有加入这个家庭' }
      member = await saveMember(OPENID, { ...member, activeFamilyId: familyId })
      return contextFor(OPENID, member)
    }

    const context = await contextFor(OPENID, member, event.initialState)
    const familyId = context.familyId
    const family = await getDocument(familyId)
    member = await getDocument(`member_${OPENID}`)

    if (action === 'save') {
      if (!event.state || typeof event.state !== 'object') return { ok: false, message: '没有可保存的数据' }
      await collection.doc(familyId).update({ data: { state: event.state, updatedAt: db.serverDate() } })
      return { ...context, state: event.state }
    }
    if (action === 'updateProfile') {
      const members = [...(family.members || [])]
      const index = members.findIndex(item => item.openid === OPENID)
      if (index < 0) return { ok: false, message: '没有找到你的家庭成员资料' }
      members[index] = { ...members[index], name: cleanName(event.memberName), mood: cleanMood(event.mood) }
      await collection.doc(familyId).update({ data: { members, updatedAt: db.serverDate() } })
      await saveMember(OPENID, { ...member, profileName: members[index].name })
      return contextFor(OPENID, await getDocument(`member_${OPENID}`))
    }
    if (action === 'setRole') {
      if (roleFor(family, OPENID) !== 'owner') return { ok: false, message: '只有家庭创建者可以设置管理员' }
      const members = [...(family.members || [])]
      const index = members.findIndex(item => item.openid === event.memberId)
      if (index < 0 || members[index].role === 'owner') return { ok: false, message: '这个成员不能修改' }
      members[index] = { ...members[index], role: event.role === 'admin' ? 'admin' : 'member' }
      await collection.doc(familyId).update({ data: { members, updatedAt: db.serverDate() } })
      return contextFor(OPENID, member)
    }
    if (action === 'removeMember') {
      const actorRole = roleFor(family, OPENID)
      const target = (family.members || []).find(item => item.openid === event.memberId)
      if (!target || target.role === 'owner' || target.openid === OPENID) return { ok: false, message: '不能移除这个成员' }
      if (!['owner', 'admin'].includes(actorRole) || (actorRole === 'admin' && target.role === 'admin')) return { ok: false, message: '你没有移除这个成员的权限' }
      const members = (family.members || []).filter(item => item.openid !== target.openid)
      await collection.doc(familyId).update({ data: { members, updatedAt: db.serverDate() } })
      const targetDoc = await getDocument(`member_${target.openid}`)
      if (targetDoc) {
        const ids = familyIdsFor(targetDoc).filter(id => id !== familyId)
        await saveMember(target.openid, { ...targetDoc, familyIds: ids, activeFamilyId: targetDoc.activeFamilyId === familyId ? (ids[0] || '') : targetDoc.activeFamilyId })
      }
      return contextFor(OPENID, member)
    }
    if (action === 'leave') {
      const actorRole = roleFor(family, OPENID)
      const members = (family.members || []).filter(item => item.openid !== OPENID)
      if (actorRole === 'owner' && !members.length) return { ok: false, message: '这是你创建的家庭，可以邀请家人加入后再转交管理' }
      let createdBy = family.createdBy
      if (actorRole === 'owner') {
        const successorIndex = Math.max(0, members.findIndex(item => item.role === 'admin'))
        members[successorIndex] = { ...members[successorIndex], role: 'owner' }
        createdBy = members[successorIndex].openid
      }
      await collection.doc(familyId).update({ data: { members, createdBy, updatedAt: db.serverDate() } })
      const ids = familyIdsFor(member).filter(id => id !== familyId)
      member = await saveMember(OPENID, { ...member, familyIds: ids, activeFamilyId: ids[0] || '' })
      return contextFor(OPENID, member, event.initialState)
    }
    return context
  } catch (error) {
    console.error(error)
    return { ok: false, message: error.message || '云端出了一点问题' }
  }
}
