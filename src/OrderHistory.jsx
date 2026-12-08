
import React, { useEffect, useState } from 'react'
import { supabase } from './supabase'

function OrderHistory({ userId }) {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function fetchOrders() {
    setLoading(true)
    setError('')

    const { data, error } = await supabase
      .from('orders')
      .select(`
        id,
        order_number,
        created_at,
        total_amount,
        status,
        payment_status,
        payment_method,
        delivery_method,
        order_items (
          product_name,
          quantity,
          price,
          subtotal
        )
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Gagal mengambil riwayat pesanan:', error.message)
      setError(error.message)
    } else {
      setOrders(data || [])
    }

    setLoading(false)
  }

  useEffect(() => {
    if (userId) {
      fetchOrders()
    }
  }, [userId])

  function formatRupiah(value) {
    return `Rp${Number(value || 0).toLocaleString('id-ID')}`
  }

  function formatDate(value) {
    return new Date(value).toLocaleString('id-ID', {
      dateStyle: 'long',
      timeStyle: 'short'
    })
  }

  function statusPesanan(status) {
    const statuses = {
      pending: 'Menunggu Konfirmasi',
      processing: 'Sedang Diproses',
      completed: 'Selesai',
      cancelled: 'Dibatalkan'
    }

    return statuses[status] || status
  }

  function statusPembayaran(status) {
    const statuses = {
      unpaid: 'Belum Dibayar',
      paid: 'Lunas',
      pending: 'Menunggu Pembayaran',
      failed: 'Gagal'
    }

    return statuses[status] || status
  }

  if (loading) {
    return (
      <section id="riwayat-pesanan">
        <h2>Riwayat Pesanan</h2>
        <p>Memuat riwayat pesanan...</p>
      </section>
    )
  }

  return (
    <section id="riwayat-pesanan" className="order-history">
      <div className="order-history-header">
        <h2>Riwayat Pesanan</h2>

        <button type="button" onClick={fetchOrders}>
          Perbarui
        </button>
      </div>

      {error ? (
        <p>Gagal mengambil riwayat pesanan: {error}</p>
      ) : orders.length === 0 ? (
        <p>Belum ada riwayat pesanan.</p>
      ) : (
        <div className="order-history-list">
          {orders.map(order => (
            <div className="history-order-card" key={order.id}>
              <div className="history-order-header">
                <div>
                  <strong>{order.order_number}</strong>
                  <p>{formatDate(order.created_at)}</p>
                </div>

                <span className="history-order-status">
                  {statusPesanan(order.status)}
                </span>
              </div>

              <div className="history-order-items">
                {order.order_items?.map((item, index) => (
                  <div key={index} className="history-order-item">
                    <span>
                      {item.product_name} × {item.quantity}
                    </span>

                    <strong>{formatRupiah(item.subtotal)}</strong>
                  </div>
                ))}
              </div>

              <div className="history-order-info">
                <p>
                  Metode Pengambilan:{' '}
                  <strong>
                    {order.delivery_method === 'delivery'
                      ? 'Diantar'
                      : 'Ambil Sendiri'}
                  </strong>
                </p>

                <p>
                  Metode Pembayaran:{' '}
                  <strong>
                    {order.payment_method === 'qris'
                      ? 'QRIS (Simulasi)'
                      : 'COD'}
                  </strong>
                </p>

                <p>
                  Status Pembayaran:{' '}
                  <strong>
                    {statusPembayaran(order.payment_status)}
                  </strong>
                </p>
              </div>

              <div className="history-order-total">
                <span>Total Pembayaran</span>
                <strong>{formatRupiah(order.total_amount)}</strong>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export default OrderHistory
