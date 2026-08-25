const store = require('../../utils/store')

const dishCategories = ['热菜', '凉菜', '汤羹', '主食', '甜品', '饮品', '小吃', '其他']
const categories = ['全部', ...dishCategories]
const tones = ['yellow', 'coral', 'green', 'blue']
const emptyForm = () => ({ id: '', name: '', note: '', ingredients: '', category: '热菜', imagePath: '', tone: 'yellow' })

Page({
  data: {
    categories,
    categoryItems: categories.map(name => ({ name, count: 0 })),
    dishCategories,
    activeCategory: '全部',
    dishes: [],
    filteredDishes: [],
    selectedCount: 0,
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
    const dishes = state.dishes.map(dish => ({ ...dish, selected: state.orderDishIds.includes(dish.id) }))
    const categoryItems = categories.map(name => ({
      name,
      count: name === '全部' ? dishes.length : dishes.filter(item => item.category === name).length
    }))
    this.setData({ dishes, categoryItems, selectedCount: state.orderDishIds.length }, () => this.applyFilter())
  },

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
    store.toggleDish(event.currentTarget.dataset.id)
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
        wx.saveFile({
          tempFilePath,
          success: saved => this.setData({ 'form.imagePath': saved.savedFilePath }),
          fail: () => this.setData({ 'form.imagePath': tempFilePath })
        })
      }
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
  },

  confirmOrder() { wx.showToast({ title: '好，今晚就吃这些', icon: 'none' }) }
})
