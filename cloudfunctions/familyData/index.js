const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const collection = db.collection('family_data')

function cleanCode(value) {
  return String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
}

function makeCode() {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  let code = ''
  for (let index = 0; index < 6; index += 1) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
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

async function createFamily(openid, initialState) {
  let code = makeCode()
  let familyId = `family_${code}`
  while (await getDocument(familyId)) {
    code = makeCode()
    familyId = `family_${code}`
  }
  const now = db.serverDate()
  await collection.doc(familyId).set({
    data: {
      type: 'family',
      code,
      state: initialState || {},
      createdBy: openid,
      createdAt: now,
      updatedAt: now
    }
  })
  await collection.doc(`member_${openid}`).set({
    data: { type: 'member', familyId, joinedAt: now }
  })
  return getDocument(familyId)
}

async function familyFor(openid, initialState) {
  const member = await getDocument(`member_${openid}`)
  if (member && member.familyId) {
    const family = await getDocument(member.familyId)
    if (family) return family
  }
  return createFamily(openid, initialState)
}

exports.main = async event => {
  try {
    const { OPENID } = cloud.getWXContext()
    if (!OPENID) return { ok: false, message: '没有取得微信身份，请重新进入小程序' }
    const action = event.action || 'load'

    if (action === 'join') {
      const code = cleanCode(event.code)
      if (code.length !== 6) return { ok: false, message: '家庭码是 6 位字母或数字' }
      const family = await getDocument(`family_${code}`)
      if (!family || family.type !== 'family') return { ok: false, message: '没有找到这个家庭码' }
      await collection.doc(`member_${OPENID}`).set({
        data: { type: 'member', familyId: `family_${code}`, joinedAt: db.serverDate() }
      })
      return { ok: true, code: family.code, state: family.state || {} }
    }

    const family = await familyFor(OPENID, event.initialState)
    const familyId = `family_${family.code}`

    if (action === 'save') {
      if (!event.state || typeof event.state !== 'object') return { ok: false, message: '没有可保存的数据' }
      await collection.doc(familyId).update({
        data: { state: event.state, updatedAt: db.serverDate() }
      })
      return { ok: true, code: family.code }
    }

    return { ok: true, code: family.code, state: family.state || {} }
  } catch (error) {
    console.error(error)
    return { ok: false, message: error.message || '云端出了一点问题' }
  }
}
