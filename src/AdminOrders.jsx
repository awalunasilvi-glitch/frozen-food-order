
import React, { useEffect, useState } from 'react'
import { supabase } from './supabase'

function AdminOrders() {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)

  const orderStatuses = [
    { value: 'pending', label: 'Menunggu konfirmasi' },
    { value: 'processing', label: 'Diproses' },
    { value: 'ready_for_pickup', label: 'Siap diambil' },
    { value: 'shipped', label: 'Dikirim' },
    { value: 'completed', label: 'Selesai' },
    { value: 'cancelled', label: 'Dibatalkan' }
  ]

  const shippingStatuses = [
    { value: 'processing', label: 'Diproses' },
    { value: 'ready_for_pickup', label: 'Siap diambil' },
    { value: 'in_transit', label: 'Dalam perjalanan' },
    { value: 'delivered', label: 'Terkirim' },
    { value: 'completed', label: 'Selesai' }
  ]

  async function fetchOrders() {
    setLoading(true)

    const { data, error } = await supabase
      .from('orders')
      .select(`
        *,
        order_items (
          id,
          product_name,
          quantity,
          price,
          subtotal
        ),
        payments (
          id,
          payment_method,
          amount,
          proof_url,
          payment_status,
          verified_at
        ),
        shipments (
          id,
          recipient_name,
          phone,
          delivery_address,
          delivery_fee,
          pickup_schedule,
          shipping_status,
          notes
        )
      `)
      .order('created_at', { ascending: false })

    if (error) {
      alert('Gagal mengambil pesanan: ' + error.message)
      setOrders([])
      setLoading(false)
      return
    }

    // Membuat URL sementara untuk melihat bukti pembayaran.
    const preparedOrders = await Promise.all(
      (data || []).map(async order => {
        const payments = Array.isArray(order.payments)
          ? order.payments
          : order.payments
            ? [order.payments]
            : []

        const preparedPayments = await Promise.all(
          payments.map(async payment => {
            if (!payment.proof_url) {
              return { ...payment, proof_signed_url: null }
            }

            const { data: signedData, error: signedError } =
              await supabase.storage
                .from('payment-proofs')
                .createSignedUrl(payment.proof_url, 3600)

            return {
              ...payment,
              proof_signed_url: signedError
                ? null
                : signedData.signedUrl
            }
          })
        )

        return {
          ...order,
          payments: preparedPayments,
          shipments: Array.isArray(order.shipments)
            ? order.shipments
            : order.shipments
              ? [order.shipments]
              : []
        }
      })
    )

    setOrders(preparedOrders)
    setLoading(false)
  }

  useEffect(() => {
    fetchOrders()
  }, [])

  function formatRupiah(value) {
    return 'Rp' + Number(value || 0).toLocaleString('id-ID')
  }

  function formatDate(value) {
    if (!value) return '-'

    return new Date(value).toLocaleString('id-ID', {
      dateStyle: 'medium',
      timeStyle: 'short'
    })
  }

  async function updateOrderStatus(orderId, status) {
    const { error } = await supabase
      .from('orders')
      .update({ status })
      .eq('id', orderId)

    if (error) {
      alert('Gagal mengubah status pesanan: ' + error.message)
      return
    }

    alert('Status pesanan berhasil diperbarui!')
    fetchOrders()
  }

  async function verifyPayment(payment, orderId, nextStatus) {
    const action = nextStatus === 'paid' ? 'menerima' : 'menolak'

    const confirmed = window.confirm(
      `Yakin ingin ${action} pembayaran ini?`
    )

    if (!confirmed) return

    const { error: paymentError } = await supabase
      .from('payments')
      .update({
        payment_status: nextStatus,
        verified_at: nextStatus === 'paid'
          ? new Date().toISOString()
          : null
      })
      .eq('id', payment.id)

    if (paymentError) {
      alert('Gagal memperbarui pembayaran: ' + paymentError.message)
      return
    }

    const { error: orderError } = await supabase
      .from('orders')
      .update({ payment_status: nextStatus })
      .eq('id', orderId)

    if (orderError) {
      alert(
        'Status pembayaran tersimpan, tetapi status pesanan gagal diperbarui: ' +
        orderError.message
      )
      fetchOrders()
      return
    }

    alert(
      nextStatus === 'paid'
        ? 'Pembayaran berhasil dikonfirmasi!'
        : 'Pembayaran berhasil ditolak!'
    )

    fetchOrders()
  }

  async function updateShippingStatus(shipmentId, status) {
    const { error } = await supabase
      .from('shipments')
      .update({ shipping_status: status })
      .eq('id', shipmentId)

    if (error) {
      alert('Gagal mengubah status pengiriman: ' + error.message)
      return
    }

    alert('Status pengiriman berhasil diperbarui!')
    fetchOrders()
  }

  return (
    <section className="admin-orders-section">
      <div className="admin-section-heading">
        <div>
          <h2>Manajemen Pesanan</h2>
          <p>Kelola pesanan dan pembayaran pelanggan.</p>
        </div>

        <button
          className="admin-edit-button"
          onClick={fetchOrders}
          disabled={loading}
        >
          {loading ? 'Memuat...' : '↻ Refresh'}
        </button>
      </div>

      {loading ? (
        <p className="admin-empty-message">Memuat pesanan...</p>
      ) : orders.length === 0 ? (
        <p className="admin-empty-message">
          Belum ada pesanan dari pelanggan.
        </p>
      ) : (
        <div className="admin-order-list">
          {orders.map(order => {
            const payments = order.payments || []
            const shipments = order.shipments || []

            return (
              <article className="admin-order-card" key={order.id}>
                <div className="admin-order-header">
                  <div>
                    <h3>{order.order_number || `Pesanan #${order.id}`}</h3>
                    <p>{formatDate(order.created_at)}</p>
                  </div>

                  <span className="admin-order-status">
                    {order.status}
                  </span>
                </div>

                <div className="admin-order-info">
                  <p><strong>Nama:</strong> {order.recipient_name}</p>
                  <p><strong>WhatsApp:</strong> {order.phone}</p>
                  <p>
                    <strong>Metode penerimaan:</strong>{' '}
                    {order.delivery_method}
                  </p>
                  {order.delivery_address && (
                    <p>
                      <strong>Alamat:</strong> {order.delivery_address}
                    </p>
                  )}
                  <p>
                    <strong>Metode pembayaran:</strong>{' '}
                    {order.payment_method}
                  </p>
                  <p>
                    <strong>Status pembayaran:</strong>{' '}
                    {order.payment_status}
                  </p>
                </div>

                <div className="admin-order-items">
                  <h4>Detail Produk</h4>

                  {(order.order_items || []).map(item => (
                    <div className="admin-order-item" key={item.id}>
                      <span>
                        {item.product_name} × {item.quantity}
                      </span>
                      <strong>{formatRupiah(item.subtotal)}</strong>
                    </div>
                  ))}
                </div>

                <div className="admin-order-total">
                  <p>Subtotal: {formatRupiah(order.subtotal)}</p>
                  <p>Biaya pengiriman: {formatRupiah(order.delivery_fee)}</p>
                  <strong>
                    Total: {formatRupiah(order.total_amount)}
                  </strong>
                </div>

                <div className="admin-payment-section">
                  <h4>Pembayaran dan Bukti Transfer</h4>

                  {payments.length === 0 ? (
                    <p>Belum ada data pembayaran.</p>
                  ) : payments.map(payment => (
                    <div key={payment.id} className="admin-payment-card">
                      <p>
                        Metode: {payment.payment_method}
                      </p>
                      <p>
                        Nominal: {formatRupiah(payment.amount)}
                      </p>
                      <p>
                        Status: {payment.payment_status}
                      </p>

                      {payment.proof_url && (
                        payment.proof_signed_url ? (
                          <a
                            className="admin-proof-link"
                            href={payment.proof_signed_url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Lihat Bukti Pembayaran
                          </a>
                        ) : (
                          <p>Bukti pembayaran tidak dapat dibuka.</p>
                        )
                      )}

                      {payment.payment_status !== 'paid' &&
                        payment.payment_status !== 'rejected' &&
                        payment.proof_url && (
                          <div className="admin-payment-actions">
                            <button
                              className="admin-confirm-button"
                              onClick={() =>
                                verifyPayment(payment, order.id, 'paid')
                              }
                            >
                              Konfirmasi Pembayaran
                            </button>

                            <button
                              className="admin-reject-button"
                              onClick={() =>
                                verifyPayment(payment, order.id, 'rejected')
                              }
                            >
                              Tolak Pembayaran
                            </button>
                          </div>
                        )}
                    </div>
                  ))}
                </div>

                <div className="admin-order-management">
                  <div className="admin-field">
                    <label>Ubah Status Pesanan</label>
                    <select
                      value={order.status}
                      onChange={e =>
                        updateOrderStatus(order.id, e.target.value)
                      }
                    >
                      {orderStatuses.map(status => (
                        <option key={status.value} value={status.value}>
                          {status.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {shipments.map(shipment => (
                    <div className="admin-shipment-card" key={shipment.id}>
                      <h4>Informasi Pengiriman</h4>

                      <p>
                        Penerima: {shipment.recipient_name || '-'}
                      </p>
                      <p>
                        Nomor WhatsApp: {shipment.phone || '-'}
                      </p>
                      <p>
                        Alamat: {shipment.delivery_address || '-'}
                      </p>
                      <p>
                        Jadwal pengambilan:{' '}
                        {formatDate(shipment.pickup_schedule)}
                      </p>

                      <div className="admin-field">
                        <label>Status Pengiriman</label>
                        <select
                          value={shipment.shipping_status}
                          onChange={e =>
                            updateShippingStatus(
                              shipment.id,
                              e.target.value
                            )
                          }
                        >
                          {shippingStatuses.map(status => (
                            <option
                              key={status.value}
                              value={status.value}
                            >
                              {status.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}

export default AdminOrders
