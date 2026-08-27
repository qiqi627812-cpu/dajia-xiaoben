const store = require('../../utils/store')

const dishCategories = ['热菜', '凉菜', '汤羹', '主食', '甜品', '饮品', '小吃', '其他']
const categories = ['全部', ...dishCategories]
const tones = ['yellow', 'coral', 'green', 'blue']
const mealTypes = [
  { key: 'breakfast', label: '早餐' },
  { key: 'lunch', label: '午餐' },
  { key: 'dinner', label: '晚餐' },
  { key: 'tea', label: '下午茶' },
  { key: 'late', label: '夜宵' }
]
const emptyForm = () => ({ id: '', name: '', note: '', ingredients: '', category: '热菜', imagePath: '', tone: 'yellow' })

Page({
  data: {
    categories,
    categoryItems: categories.map(name => ({ name, count: 0 })),
    dishCategories,
    mealTypes,
    activeMeal: 'dinner',
    activeCategory: '全部',
    dishes: [],
    filteredDishes: [],
    selectedCount: 0,
    selectedDishes: [],
    showSelection: false,
    showEditor: false,
    isEditing: false,
    categoryIndex: 0,
    form: emptyForm()
  },

  onShow() {
    this.load()
    store.refreshFromCloud().then(changed => { if (changed) this.load() }).catch(error => console.error('菜单同步失败', error))
  },

  load() {
    const state = store.getState()
    const selectedIds = state.mealOrders[this.data.activeMeal] || []
    const dishes = state.dishes.map(dish => ({ ...dish, selected: selectedIds.includes(dish.id) }))
    const categoryItems = categories.map(name => ({
      name,
      count: name === '全部' ? dishes.length : dishes.filter(item => item.category === name).length
    }))
    this.setData({
      dishes,
      categoryItems,
      selectedCount: selectedIds.length,
      selectedDishes: selectedIds.map(id => state.dishes.find(dish => dish.id === id)).filter(Boolean)
    }, () => this.applyFilter())
  },

  chooseMeal(event) {
    this.setData({ activeMeal: event.currentTarget.dataset.meal, showSelection: false }, () => this.load())
  },

  toggleSelection() { this.setData({ showSelection: !this.data.showSelection }) },

  applyFilter() {
    const { dishes, activeCategory } = this.data
    this.setData({ filteredDishes: activeCategory === '全部' ? dishes : dishes.filter(item => item.category === activeCategory) })
  },

  chooseCategory(event) {
    this.setData({ activeCategory: event.currentTarget.dataset.category }, () => {
      this.applyFilter()
      wx.pageScrollTo({ scrollTop: 130, duration: 180 })
    })
  },

  toggleDish(event) {
    store.toggleDish(event.currentTarget.dataset.id, this.data.activeMeal)
    wx.vibrateShort({ type: 'light' })
    this.load()
  },

  openAdd() {
    this.setData({ showEditor: true, isEditing: false, categoryIndex: 0, form: emptyForm() })
  },

  openEdit(event) {
    const dish = this.data.dishes.find(item => item.id === event.currentTarget.dataset.id)
    if (!dish) return
    this.setData({
      showEditor: true,
      isEditing: true,
      categoryIndex: Math.max(0, dishCategories.indexOf(dish.category)),
      form: { ...emptyForm(), ...dish }
    })
  },

  closeEditor() { this.setData({ showEditor: false }) },
  stopTap() {},

  inputForm(event) {
    this.setData({ [`form.${event.currentTarget.dataset.field}`]: event.detail.value })
  },

  chooseDishCategory(event) {
    const index = Number(event.detail.value)
    this.setData({ categoryIndex: index, 'form.category': dishCategories[index] })
  },

  choosePhoto() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      sizeType: ['compressed'],
      success: result => {
        const tempFilePath = result.tempFiles[0].tempFilePath
        if (typeof wx.cropImage !== 'function') {
          this.keepPhoto(tempFilePath)
          wx.showToast({ title: '当前微信版本不支持裁剪，已使用原图', icon: 'none' })
          return
        }
        wx.cropImage({
          src: tempFilePath,
          cropScale: '1:1',
          success: cropped => this.keepPhoto(cropped.tempFilePath),
          fail: error => {
            if (!String(error.errMsg || '').includes('cancel')) this.keepPhoto(tempFilePath)
          }
        })
      },
      fail: error => {
        const message = String(error && error.errMsg || '').toLowerCase()
        if (message.includes('cancel')) return
        const denied = message.includes('auth deny') || message.includes('permission denied') || message.includes('authorize denied')
        if (!denied) return wx.showToast({ title: '照片没选上，再试一次吧', icon: 'none' })
        wx.showModal({
          title: '需要照片权限',
          content: '之前拒绝过也没关系，可以去设置里重新开启。',
          confirmText: '去设置',
          confirmColor: '#E96D8B',
          success: result => { if (result.confirm) this.openMediaPermission() }
        })
      }
    })
  },

  openMediaPermission() {
    const afterOpen = () => wx.showToast({ title: '开启后，再点一次添加照片', icon: 'none' })
    const fallback = () => {
      if (typeof wx.openSetting !== 'function') return wx.showToast({ title: '请在手机设置里开启微信的照片权限', icon: 'none' })
      wx.openSetting({ success: afterOpen, fail: () => wx.showToast({ title: '请在手机设置里开启微信的照片权限', icon: 'none' }) })
    }
    if (typeof wx.openAppAuthorizeSetting === 'function') wx.openAppAuthorizeSetting({ success: afterOpen, fail: fallback })
    else fallback()
  },

  keepPhoto(tempFilePath) {
    wx.saveFile({
      tempFilePath,
      success: saved => this.setData({ 'form.imagePath': saved.savedFilePath }),
      fail: () => this.setData({ 'form.imagePath': tempFilePath })
    })
  },

  removePhoto() { this.setData({ 'form.imagePath': '' }) },

  async saveDish() {
    const form = this.data.form
    if (!form.name.trim()) {
      wx.showToast({ title: '先写个菜名吧', icon: 'none' })
      return
    }
    let imagePath = form.imagePath
    if (imagePath && !imagePath.startsWith('cloud://')) {
      wx.showLoading({ title: '在存照片' })
      try {
        imagePath = await store.uploadDishImage(imagePath)
      } catch (error) {
        wx.hideLoading()
        wx.showToast({ title: '照片没存好，再试一次吧', icon: 'none' })
        return
      }
      wx.hideLoading()
    }
    const dish = {
      name: form.name.trim(),
      note: form.note.trim(),
      ingredients: form.ingredients.trim(),
      category: form.category,
      imagePath,
      tone: form.tone || tones[Math.floor(Math.random() * tones.length)]
    }
    if (this.data.isEditing) store.updateDish(form.id, dish)
    else store.addDish({ ...dish, tone: tones[Math.floor(Math.random() * tones.length)] })
    this.setData({ showEditor: false })
    wx.showToast({ title: this.data.isEditing ? '改好啦' : '放进菜单啦', icon: 'success' })
    this.load()
    store.flushCloud().catch(() => wx.showToast({ title: '已存在手机里，稍后再同步', icon: 'none' }))
  },

  deleteDish() {
    const { id, name } = this.data.form
    wx.showModal({
      title: `删掉“${name}”？`,
      content: '以后想吃的话还可以再加回来。',
      confirmText: '删掉',
      confirmColor: '#B94C43',
      success: result => {
        if (result.confirm) {
          store.deleteDish(id)
          this.setData({ showEditor: false })
          this.load()
        }
      }
    })
  }
})
