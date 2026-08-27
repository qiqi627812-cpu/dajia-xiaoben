const store = require('../../utils/store')

const moodOptions = [
  { key: 'happy', label: '开心', icon: '/assets/moods/happy.png' },
  { key: 'calm', label: '平静', icon: '/assets/moods/calm.png' },
  { key: 'tired', label: '有点累', icon: '/assets/moods/tired.png' },
  { key: 'hungry', label: '饿啦', icon: '/assets/moods/hungry.png' },
  { key: 'upset', label: '有点生气', icon: '/assets/moods/upset.png' },
  { key: 'sad', label: '不太开心', icon: '/assets/moods/sad.png' }
]
const moodMap = moodOptions.reduce((result, item) => ({ ...result, [item.key]: item }), {})

Page({
  data: {
    moodOptions,
    memberNameDraft: '',
    selectedMood: 'calm',
    selectedMoodIcon: moodMap.calm.icon,
    saving: false
  },

  onShow() {
    this.load()
    store.refreshFromCloud().then(changed => {
      if (changed) this.load()
    }).catch(error => console.error('心情同步失败', error))
  },

  load() {
    const current = store.getFamilyContext().currentMember || { name: '我', mood: 'calm' }
    const selectedMood = moodMap[current.mood] ? current.mood : 'calm'
    this.setData({ memberNameDraft: current.name || '', selectedMood, selectedMoodIcon: moodMap[selectedMood].icon })
  },

  inputMemberName(event) { this.setData({ memberNameDraft: event.detail.value }) },
  chooseMood(event) {
    const selectedMood = event.currentTarget.dataset.mood
    this.setData({ selectedMood, selectedMoodIcon: (moodMap[selectedMood] || moodMap.calm).icon })
  },

  async saveProfile() {
    const name = this.data.memberNameDraft.trim()
    if (!name) return wx.showToast({ title: '先写下你的名字吧', icon: 'none' })
    if (this.data.saving) return
    this.setData({ saving: true })
    try {
      await store.updateMemberProfile(name, this.data.selectedMood)
      wx.showToast({ title: '家人能看到啦', icon: 'success' })
      setTimeout(() => wx.navigateBack(), 650)
    } catch (error) {
      wx.showToast({ title: error.message || '没保存上，再试一次', icon: 'none' })
    } finally {
      this.setData({ saving: false })
    }
  }
})
