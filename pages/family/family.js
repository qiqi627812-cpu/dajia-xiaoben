const store = require('../../utils/store')

const moodMeta = {
  happy: { label: '开心', icon: '/assets/moods/happy.png' },
  calm: { label: '平静', icon: '/assets/moods/calm.png' },
  tired: { label: '有点累', icon: '/assets/moods/tired.png' },
  hungry: { label: '饿啦', icon: '/assets/moods/hungry.png' },
  upset: { label: '有点生气', icon: '/assets/moods/upset.png' },
  sad: { label: '不太开心', icon: '/assets/moods/sad.png' }
}
const roleLabels = { owner: '创建者', admin: '管理员', member: '成员' }

Page({
  data: {
    cloudConfigured: false,
    cloudConnected: false,
    familyName: '我们家',
    familyNameDraft: '',
    familyCode: '',
    familyList: [],
    familyMembers: [],
    currentMember: null,
    currentRole: 'member',
    joinCode: '',
    newFamilyName: '',
    joiningFamily: false,
    creatingFamily: false,
    familyBusy: false
  },

  onShow() {
    this.load()
    store.refreshFromCloud().then(changed => {
      if (changed) this.load()
    }).catch(error => console.error('家庭管理同步失败', error))
  },

  load() {
    const status = store.getCloudStatus()
    const context = store.getFamilyContext()
    const currentRole = (context.currentMember && context.currentMember.role) || 'member'
    const familyMembers = (context.members || []).map(member => {
      const mood = moodMeta[member.mood] || moodMeta.calm
      return {
        ...member,
        moodIcon: mood.icon,
        moodLabel: mood.label,
        roleLabel: roleLabels[member.role] || '成员',
        canChangeRole: currentRole === 'owner' && !member.isMe && member.role !== 'owner',
        canRemove: !member.isMe && member.role !== 'owner' && (currentRole === 'owner' || (currentRole === 'admin' && member.role === 'member'))
      }
    })
    const familyName = store.getState().familyName || '我们家'
    this.setData({
      cloudConfigured: status.configured,
      cloudConnected: status.enabled,
      familyCode: status.familyCode || '',
      familyName,
      familyNameDraft: familyName,
      familyList: context.families || [],
      familyMembers,
      currentMember: context.currentMember ? {
        ...context.currentMember,
        moodIcon: (moodMeta[context.currentMember.mood] || moodMeta.calm).icon
      } : null,
      currentRole
    })
  },

  goMood() { wx.navigateTo({ url: '/pages/mood/mood' }) },
  inputJoinCode(event) { this.setData({ joinCode: event.detail.value.toUpperCase() }) },
  inputFamilyName(event) { this.setData({ familyNameDraft: event.detail.value }) },
  inputNewFamilyName(event) { this.setData({ newFamilyName: event.detail.value }) },

  saveFamilyName() {
    const familyName = this.data.familyNameDraft.trim()
    if (!familyName) return wx.showToast({ title: '先写一个家庭名称吧', icon: 'none' })
    store.updateFamilySettings({ familyName })
    this.setData({ familyName })
    store.flushCloud().then(() => this.load()).catch(() => wx.showToast({ title: '已经存在手机里，稍后再同步', icon: 'none' }))
    wx.showToast({ title: '家庭名称改好啦', icon: 'success' })
  },

  copyFamilyCode() {
    if (this.data.familyCode) wx.setClipboardData({ data: this.data.familyCode })
  },

  async joinFamily() {
    const code = this.data.joinCode.trim().toUpperCase()
    const name = ((this.data.currentMember && this.data.currentMember.name) || '').trim()
    if (!name) return wx.showToast({ title: '先去设置自己的名字', icon: 'none' })
    if (code.length !== 6) return wx.showToast({ title: '家庭码是 6 位哦', icon: 'none' })
    if (this.data.familyBusy) return
    this.setData({ joiningFamily: true, familyBusy: true })
    wx.showLoading({ title: '正在加入' })
    try {
      await store.joinFamily(code, name)
      wx.hideLoading()
      this.setData({ joinCode: '' })
      this.load()
      wx.showToast({ title: '已经加入这个家', icon: 'success' })
    } catch (error) {
      wx.hideLoading()
      wx.showToast({ title: error.message || '没连上，再试一次吧', icon: 'none' })
    } finally {
      this.setData({ joiningFamily: false, familyBusy: false })
    }
  },

  async createFamily() {
    const familyName = this.data.newFamilyName.trim()
    const memberName = ((this.data.currentMember && this.data.currentMember.name) || '').trim()
    if (!familyName) return wx.showToast({ title: '给新家起个名字吧', icon: 'none' })
    if (!memberName) return wx.showToast({ title: '先去设置自己的名字', icon: 'none' })
    if (this.data.familyBusy) return
    this.setData({ creatingFamily: true, familyBusy: true })
    try {
      await store.createFamily(familyName, memberName)
      this.setData({ newFamilyName: '' })
      this.load()
      wx.showToast({ title: '新家建好啦', icon: 'success' })
    } catch (error) {
      wx.showToast({ title: error.message || '没建好，再试一次', icon: 'none' })
    } finally {
      this.setData({ creatingFamily: false, familyBusy: false })
    }
  },

  async switchFamily(event) {
    const familyId = event.currentTarget.dataset.id
    const currentId = store.getFamilyContext().familyId
    if (!familyId || familyId === currentId || this.data.familyBusy) return
    this.setData({ familyBusy: true })
    wx.showLoading({ title: '正在切换' })
    try {
      await store.switchFamily(familyId)
      wx.hideLoading()
      this.load()
      wx.showToast({ title: '已经切换家庭', icon: 'success' })
    } catch (error) {
      wx.hideLoading()
      wx.showToast({ title: error.message || '切换失败', icon: 'none' })
    } finally {
      this.setData({ familyBusy: false })
    }
  },

  changeMemberRole(event) {
    const { id, role, name } = event.currentTarget.dataset
    const nextRole = role === 'admin' ? 'member' : 'admin'
    wx.showModal({
      title: nextRole === 'admin' ? `把${name}设为管理员？` : `取消${name}的管理员？`,
      content: nextRole === 'admin' ? '管理员可以管理普通成员，也能一起维护家里的内容。' : '取消后，对方仍然是家庭成员。',
      confirmText: nextRole === 'admin' ? '设为管理员' : '取消权限',
      success: async result => {
        if (!result.confirm) return
        try {
          await store.setMemberRole(id, nextRole)
          this.load()
          wx.showToast({ title: '权限改好啦', icon: 'success' })
        } catch (error) {
          wx.showToast({ title: error.message || '没有改成功', icon: 'none' })
        }
      }
    })
  },

  removeMember(event) {
    const { id, name } = event.currentTarget.dataset
    wx.showModal({
      title: `移除${name}？`,
      content: '对方会离开这个家庭，但在其他家庭里的内容不会受影响。',
      confirmText: '确认移除',
      confirmColor: '#C86679',
      success: async result => {
        if (!result.confirm) return
        try {
          await store.removeMember(id)
          this.load()
          wx.showToast({ title: '已经移除', icon: 'success' })
        } catch (error) {
          wx.showToast({ title: error.message || '没有移除成功', icon: 'none' })
        }
      }
    })
  },

  leaveFamily() {
    wx.showModal({
      title: '退出这个家庭？',
      content: '退出后，这个家庭的菜单、账本和备忘将不再显示。',
      confirmText: '确认退出',
      confirmColor: '#C86679',
      success: async result => {
        if (!result.confirm) return
        try {
          await store.leaveFamily()
          this.load()
          wx.showToast({ title: '已经退出', icon: 'success' })
        } catch (error) {
          wx.showToast({ title: error.message || '没有退出成功', icon: 'none' })
        }
      }
    })
  }
})
