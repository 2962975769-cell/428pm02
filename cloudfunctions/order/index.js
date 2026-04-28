const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command

// 生成订单号
const generateOrderNo = () => {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  const random = Math.random().toString(36).substr(2, 8).toUpperCase()
  return `${year}${month}${day}${random}`
}

// 云函数入口函数
exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const { action, data } = event

  switch (action) {
    case 'create':
      return createOrder(wxContext.OPENID, data)
    case 'list':
      return getOrderList(wxContext.OPENID, data)
    case 'detail':
      return getOrderDetail(wxContext.OPENID, data)
    case 'cancel':
      return cancelOrder(wxContext.OPENID, data)
    case 'pay':
      return payOrder(wxContext.OPENID, data)
    case 'confirmReceive':
      return confirmReceive(wxContext.OPENID, data)
    default:
      return {
        code: -1,
        message: '未知操作'
      }
  }
}

// 创建订单
async function createOrder(openid, data) {
  const { 
    goodsList, 
    address, 
    remark, 
    couponId, 
    distributorId,
    pointsUsed 
  } = data

  try {
    let totalAmount = 0
    let discountAmount = 0
    let freight = 0
    let commissionAmount = 0

    goodsList.forEach(item => {
      totalAmount += item.price * item.quantity
      
      if (item.commissionRate) {
        commissionAmount += item.price * item.quantity * item.commissionRate / 100
      } else if (item.commissionAmount) {
        commissionAmount += item.commissionAmount * item.quantity
      }
    })

    const orderNo = generateOrderNo()

    const userResult = await db.collection('users').where({
      _openid: openid
    }).get()

    if (userResult.data.length === 0) {
      return {
        code: -1,
        message: '用户不存在'
      }
    }

    const userId = userResult.data[0]._id

    const pointsEarned = Math.floor(totalAmount / 10)

    const orderData = {
      orderNo,
      userId,
      _openid: openid,
      totalAmount,
      discountAmount,
      payAmount: totalAmount - discountAmount,
      freight,
      pointsUsed: pointsUsed || 0,
      pointsEarned,
      status: 'pending_pay',
      payStatus: 'pending',
      shipStatus: 'pending',
      address,
      remark: remark || '',
      couponId: couponId || '',
      distributorId: distributorId || '',
      commissionAmount,
      commissionSettled: false,
      createTime: db.serverDate(),
      updateTime: db.serverDate()
    }

    const orderResult = await db.collection('orders').add({
      data: orderData
    })

    const orderId = orderResult._id

    const orderItems = goodsList.map(item => ({
      orderId,
      orderNo,
      goodsId: item._id,
      goodsName: item.name,
      goodsImage: item.image,
      specs: item.selectedSpec || {},
      price: item.price,
      quantity: item.quantity,
      totalAmount: item.price * item.quantity,
      commissionRate: item.commissionRate || 0,
      commissionAmount: item.commissionAmount || 0,
      refundStatus: 'none',
      createTime: db.serverDate()
    }))

    for (const item of orderItems) {
      await db.collection('order_items').add({
        data: item
      })
    }

    if (distributorId) {
      await updateDistributorTeam(distributorId, userId)
    }

    return {
      code: 0,
      message: '订单创建成功',
      data: {
        orderId,
        orderNo
      }
    }

  } catch (err) {
    console.error('创建订单失败:', err)
    return {
      code: -1,
      message: '创建订单失败',
      error: err.message
    }
  }
}

// 获取订单列表
async function getOrderList(openid, data) {
  const { status, page = 1, pageSize = 20, merchantId } = data

  try {
    let query = db.collection('orders')

    if (merchantId) {
      query = query.where({ merchantId })
    } else {
      query = query.where({ _openid: openid })
    }

    if (status && status !== 'all') {
      query = query.where({ status })
    }

    const countResult = await query.count()
    const total = countResult.total

    const skip = (page - 1) * pageSize
    const listResult = await query
      .orderBy('createTime', 'desc')
      .skip(skip)
      .limit(pageSize)
      .get()

    const orderIds = listResult.data.map(item => item._id)
    let orderItemsMap = {}

    if (orderIds.length > 0) {
      const itemsResult = await db.collection('order_items')
        .where({
          orderId: _.in(orderIds)
        })
        .get()

      itemsResult.data.forEach(item => {
        if (!orderItemsMap[item.orderId]) {
          orderItemsMap[item.orderId] = []
        }
        orderItemsMap[item.orderId].push(item)
      })
    }

    const orders = listResult.data.map(order => ({
      ...order,
      items: orderItemsMap[order._id] || []
    }))

    return {
      code: 0,
      message: '获取订单列表成功',
      data: {
        list: orders,
        total,
        page,
        pageSize,
        hasMore: page * pageSize < total
      }
    }

  } catch (err) {
    console.error('获取订单列表失败:', err)
    return {
      code: -1,
      message: '获取订单列表失败',
      error: err.message
    }
  }
}

// 获取订单详情
async function getOrderDetail(openid, data) {
  const { orderId } = data

  try {
    const orderResult = await db.collection('orders')
      .doc(orderId)
      .get()

    const order = orderResult.data

    if (order._openid !== openid) {
      return {
        code: -1,
        message: '无权查看该订单'
      }
    }

    const itemsResult = await db.collection('order_items')
      .where({ orderId })
      .get()

    return {
      code: 0,
      message: '获取订单详情成功',
      data: {
        ...order,
        items: itemsResult.data
      }
    }

  } catch (err) {
    console.error('获取订单详情失败:', err)
    return {
      code: -1,
      message: '获取订单详情失败',
      error: err.message
    }
  }
}

// 取消订单
async function cancelOrder(openid, data) {
  const { orderId, reason } = data

  try {
    const orderResult = await db.collection('orders')
      .doc(orderId)
      .get()

    const order = orderResult.data

    if (order._openid !== openid) {
      return {
        code: -1,
        message: '无权操作该订单'
      }
    }

    if (order.status !== 'pending_pay') {
      return {
        code: -1,
        message: '当前订单状态不可取消'
      }
    }

    await db.collection('orders')
      .doc(orderId)
      .update({
        data: {
          status: 'cancelled',
          cancelReason: reason || '',
          cancelTime: db.serverDate(),
          updateTime: db.serverDate()
        }
      })

    return {
      code: 0,
      message: '订单取消成功'
    }

  } catch (err) {
    console.error('取消订单失败:', err)
    return {
      code: -1,
      message: '取消订单失败',
      error: err.message
    }
  }
}

// 支付订单
async function payOrder(openid, data) {
  const { orderId, paymentMethod } = data

  try {
    const orderResult = await db.collection('orders')
      .doc(orderId)
      .get()

    const order = orderResult.data

    if (order._openid !== openid) {
      return {
        code: -1,
        message: '无权操作该订单'
      }
    }

    if (order.status !== 'pending_pay') {
      return {
        code: -1,
        message: '当前订单状态不可支付'
      }
    }

    await db.collection('orders')
      .doc(orderId)
      .update({
        data: {
          status: 'pending_ship',
          payStatus: 'paid',
          paymentMethod: paymentMethod || 'wechat',
          payTime: db.serverDate(),
          updateTime: db.serverDate()
        }
      })

    if (order.distributorId && order.commissionAmount > 0) {
      await createCommissionRecords(order)
    }

    if (order.pointsEarned > 0) {
      await addPoints(order.userId, order.pointsEarned, '订单消费赠送', orderId)
    }

    const itemsResult = await db.collection('order_items')
      .where({ orderId })
      .get()

    for (const item of itemsResult.data) {
      await db.collection('goods').doc(item.goodsId).update({
        data: {
          sales: _.inc(item.quantity),
          stock: _.inc(-item.quantity)
        }
      })
    }

    return {
      code: 0,
      message: '支付成功'
    }

  } catch (err) {
    console.error('支付订单失败:', err)
    return {
      code: -1,
      message: '支付失败',
      error: err.message
    }
  }
}

// 确认收货
async function confirmReceive(openid, data) {
  const { orderId } = data

  try {
    const orderResult = await db.collection('orders')
      .doc(orderId)
      .get()

    const order = orderResult.data

    if (order._openid !== openid) {
      return {
        code: -1,
        message: '无权操作该订单'
      }
    }

    if (order.status !== 'pending_receive') {
      return {
        code: -1,
        message: '当前订单状态不可确认收货'
      }
    }

    await db.collection('orders')
      .doc(orderId)
      .update({
        data: {
          status: 'completed',
          receiveTime: db.serverDate(),
          completeTime: db.serverDate(),
          updateTime: db.serverDate()
        }
      })

    return {
      code: 0,
      message: '确认收货成功'
    }

  } catch (err) {
    console.error('确认收货失败:', err)
    return {
      code: -1,
      message: '确认收货失败',
      error: err.message
    }
  }
}

// 更新分销商团队关系
async function updateDistributorTeam(distributorId, memberId) {
  try {
    const teamResult = await db.collection('teams').where({
      distributorId,
      memberId
    }).get()

    if (teamResult.data.length === 0) {
      const distributorResult = await db.collection('users').doc(distributorId).get()
      const distributor = distributorResult.data

      await db.collection('teams').add({
        data: {
          distributorId,
          memberId,
          level: 1,
          parentId: distributor.parentDistributorId || '',
          status: 1,
          createTime: db.serverDate()
        }
      })

      await db.collection('users').doc(distributorId).update({
        data: {
          teamCount: _.inc(1)
        }
      })
    }
  } catch (err) {
    console.error('更新分销商团队失败:', err)
  }
}

// 创建佣金记录
async function createCommissionRecords(order) {
  try {
    const itemsResult = await db.collection('order_items')
      .where({ orderId: order._id })
      .get()

    const distributorResult = await db.collection('users').doc(order.distributorId).get()
    const distributor = distributorResult.data

    for (const item of itemsResult.data) {
      let commissionAmount = 0
      
      if (item.commissionAmount > 0) {
        commissionAmount = item.commissionAmount
      } else if (item.commissionRate > 0) {
        commissionAmount = item.totalAmount * item.commissionRate / 100
      }

      if (commissionAmount > 0) {
        await db.collection('commissions').add({
          data: {
            distributorId: order.distributorId,
            orderId: order._id,
            orderNo: order.orderNo,
            orderItemId: item._id,
            goodsId: item.goodsId,
            goodsName: item.goodsName,
            level: 1,
            amount: commissionAmount,
            rate: item.commissionRate || 0,
            status: 'pending',
            createTime: db.serverDate()
          }
        })
      }
    }

    if (distributor.parentDistributorId) {
      for (const item of itemsResult.data) {
        const parentCommissionRate = 3
        const parentCommissionAmount = item.totalAmount * parentCommissionRate / 100

        if (parentCommissionAmount > 0) {
          await db.collection('commissions').add({
            data: {
              distributorId: distributor.parentDistributorId,
              orderId: order._id,
              orderNo: order.orderNo,
              orderItemId: item._id,
              goodsId: item.goodsId,
              goodsName: item.goodsName,
              level: 2,
              amount: parentCommissionAmount,
              rate: parentCommissionRate,
              status: 'pending',
              createTime: db.serverDate()
            }
          })
        }
      }
    }
  } catch (err) {
    console.error('创建佣金记录失败:', err)
  }
}

// 添加积分
async function addPoints(userId, amount, description, orderId) {
  try {
    const userResult = await db.collection('users').doc(userId).get()
    const user = userResult.data
    const newBalance = (user.points || 0) + amount

    await db.collection('users').doc(userId).update({
      data: {
        points: newBalance,
        updateTime: db.serverDate()
      }
    })

    await db.collection('points_records').add({
      data: {
        userId,
        type: 'income',
        amount,
        balance: newBalance,
        description,
        orderId: orderId || '',
        createTime: db.serverDate()
      }
    })
  } catch (err) {
    console.error('添加积分失败:', err)
  }
}
