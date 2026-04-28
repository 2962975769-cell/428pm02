// 云函数入口文件
const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()

// 云函数入口函数
exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  
  const collections = [
    'users',
    'goods',
    'categories',
    'orders',
    'order_items',
    'carts',
    'commissions',
    'teams',
    'withdraws',
    'coupons',
    'user_coupons',
    'groups',
    'group_orders',
    'seckills',
    'favorites',
    'addresses',
    'banners',
    'after_sales',
    'points_records',
    'settings'
  ]

  try {
    const results = []
    
    for (const collection of collections) {
      try {
        const countResult = await db.collection(collection).count()
        results.push({
          collection: collection,
          exists: true,
          count: countResult.total
        })
      } catch (err) {
        if (err.errCode === -502002) {
          results.push({
            collection: collection,
            exists: false,
            message: '集合不存在，需要在云开发控制台创建'
          })
        } else {
          results.push({
            collection: collection,
            error: err.message
          })
        }
      }
    }
    
    return {
      code: 0,
      message: '数据库初始化检查完成',
      data: results
    }
  } catch (err) {
    console.error('数据库初始化失败:', err)
    return {
      code: -1,
      message: '数据库初始化失败',
      error: err
    }
  }
}
