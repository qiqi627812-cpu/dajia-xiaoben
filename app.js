const store = require('./utils/store')

App({
  onLaunch() {
    store.ensureState()
    store.initCloud()
  }
})
