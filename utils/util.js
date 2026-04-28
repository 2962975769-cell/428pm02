const formatTime = date => {
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hour = date.getHours()
  const minute = date.getMinutes()
  const second = date.getSeconds()

  return `${[year, month, day].map(formatNumber).join('-')} ${[hour, minute, second].map(formatNumber).join(':')}`
}

const formatDate = date => {
  const year = date.getFullYear()
  const month = date.getMonth() + 1
  const day = date.getDate()

  return `${[year, month, day].map(formatNumber).join('-')}`
}

const formatNumber = n => {
  n = n.toString()
  return n[1] ? n : `0${n}`
}

const formatPrice = price => {
  return parseFloat(price).toFixed(2)
}

const formatSales = sales => {
  if (sales >= 10000) {
    return (sales / 10000).toFixed(1) + '万'
  }
  return sales.toString()
}

const showToast = (title, icon = 'none', duration = 2000) => {
  wx.showToast({
    title: title,
    icon: icon,
    duration: duration
  })
}

const showLoading = (title = '加载中...') => {
  wx.showLoading({
    title: title,
    mask: true
  })
}

const hideLoading = () => {
  wx.hideLoading()
}

const showModal = (title, content, showCancel = true) => {
  return new Promise((resolve, reject) => {
    wx.showModal({
      title: title,
      content: content,
      showCancel: showCancel,
      success: (res) => {
        if (res.confirm) {
          resolve(true)
        } else {
          resolve(false)
        }
      },
      fail: (err) => {
        reject(err)
      }
    })
  })
}

const debounce = (fn, delay = 500) => {
  let timer = null
  return function (...args) {
    if (timer) {
      clearTimeout(timer)
    }
    timer = setTimeout(() => {
      fn.apply(this, args)
    }, delay)
  }
}

const throttle = (fn, delay = 500) => {
  let lastTime = 0
  return function (...args) {
    const now = Date.now()
    if (now - lastTime >= delay) {
      lastTime = now
      fn.apply(this, args)
    }
  }
}

const getRandomId = () => {
  return Date.now().toString(36) + Math.random().toString(36).substr(2)
}

const deepClone = obj => {
  if (obj === null || typeof obj !== 'object') {
    return obj
  }
  const clone = Array.isArray(obj) ? [] : {}
  for (let key in obj) {
    if (obj.hasOwnProperty(key)) {
      clone[key] = deepClone(obj[key])
    }
  }
  return clone
}

const getCurrentPage = () => {
  const pages = getCurrentPages()
  return pages[pages.length - 1]
}

const navigateTo = (url) => {
  wx.navigateTo({
    url: url
  })
}

const redirectTo = (url) => {
  wx.redirectTo({
    url: url
  })
}

const switchTab = (url) => {
  wx.switchTab({
    url: url
  })
}

const navigateBack = (delta = 1) => {
  wx.navigateBack({
    delta: delta
  })
}

const getStorageSync = (key) => {
  try {
    return wx.getStorageSync(key)
  } catch (e) {
    console.error('获取缓存失败:', e)
    return null
  }
}

const setStorageSync = (key, data) => {
  try {
    wx.setStorageSync(key, data)
  } catch (e) {
    console.error('设置缓存失败:', e)
  }
}

const removeStorageSync = (key) => {
  try {
    wx.removeStorageSync(key)
  } catch (e) {
    console.error('删除缓存失败:', e)
  }
}

module.exports = {
  formatTime,
  formatDate,
  formatPrice,
  formatSales,
  showToast,
  showLoading,
  hideLoading,
  showModal,
  debounce,
  throttle,
  getRandomId,
  deepClone,
  getCurrentPage,
  navigateTo,
  redirectTo,
  switchTab,
  navigateBack,
  getStorageSync,
  setStorageSync,
  removeStorageSync
}
