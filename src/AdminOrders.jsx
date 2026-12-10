
import React, { useEffect, useState } from 'react'
import { supabase } from './supabase'

function getTodayJakarta() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date())
}

function getJakartaDate(value) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date(value))
}

function AdminOrders() {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [totalProducts, setTotalProducts] = useState(0)
  const [reportPeriod, setReportPeriod] = useState('daily')
  const [reportDate, setReportDate] = useState(getTodayJakarta())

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

    // Mengambil jumlah seluruh produk.
    const { count, error: productError } = await supabase
      .from('products')
      .select('*', { count: 'exact', head: true })

    if (productError) {
      console.error('Gagal mengambil jumlah produk:', productError.message)
    } else {
      setTotalProducts(count || 0)
    }

    // Mengambil seluruh data pesanan.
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
      timeStyle: 'short',
      timeZone: 'Asia/Jakarta'
    })
  }

  function formatReportDate(value) {
    if (!value) return '-'

    return new Date(value).toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Jakarta'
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
    await fetchOrders()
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
      await fetchOrders()
      return
    }

    alert(
      nextStatus === 'paid'
        ? 'Pembayaran berhasil dikonfirmasi!'
        : 'Pembayaran berhasil ditolak!'
    )

    await fetchOrders()
  }

  // Mengubah status pembayaran dari laporan administrasi.
  async function updateReportPaymentStatus(orderId, nextStatus) {
    const action = nextStatus === 'paid'
      ? 'menandai pembayaran sebagai sudah lunas'
      : 'mengubah pembayaran menjadi belum lunas'

    const confirmed = window.confirm(
      `Yakin ingin ${action}?`
    )

    if (!confirmed) {
      await fetchOrders()
      return
    }

    const { error: paymentError } = await supabase
      .from('payments')
      .update({
        payment_status: nextStatus,
        verified_at: nextStatus === 'paid'
          ? new Date().toISOString()
          : null
      })
      .eq('order_id', orderId)

    if (paymentError) {
      alert(
        'Gagal memperbarui status pembayaran: ' +
        paymentError.message
      )
      await fetchOrders()
      return
    }

    const { error: orderError } = await supabase
      .from('orders')
      .update({ payment_status: nextStatus })
      .eq('id', orderId)

    if (orderError) {
      alert(
        'Data pembayaran berhasil diperbarui, tetapi status pesanan gagal diperbarui: ' +
        orderError.message
      )
      await fetchOrders()
      return
    }

    alert(
      nextStatus === 'paid'
        ? 'Pembayaran berhasil ditandai sudah lunas!'
        : 'Status pembayaran berhasil diubah menjadi belum lunas!'
    )

    await fetchOrders()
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
    await fetchOrders()
  }

  // Menghitung total omzet dari pesanan yang sudah lunas.
  const totalRevenue = orders
    .filter(order => order.payment_status === 'paid')
    .reduce(
      (total, order) => total + Number(order.total_amount || 0),
      0
    )

  // Pesanan aktif tidak menampilkan pesanan selesai dan dibatalkan.
  const activeOrders = orders.filter(order =>
    order.status !== 'completed' &&
    order.status !== 'cancelled'
  )

  // Mengambil semua pesanan yang sudah selesai untuk laporan.
  const completedOrders = orders.filter(
    order => order.status === 'completed'
  )

  // Menentukan rentang tanggal laporan.
  function getReportRange() {
    const [year, month, day] = reportDate.split('-').map(Number)

    const selected = new Date(Date.UTC(year, month - 1, day))

    let start
    let end

    if (reportPeriod === 'daily') {
      start = reportDate

      const next = new Date(selected)
      next.setUTCDate(next.getUTCDate() + 1)

      end = next.toISOString().slice(0, 10)
    }

    if (reportPeriod === 'weekly') {
      const dayOfWeek = selected.getUTCDay()
      const difference = (dayOfWeek + 6) % 7

      const monday = new Date(selected)
      monday.setUTCDate(monday.getUTCDate() - difference)

      const nextMonday = new Date(monday)
      nextMonday.setUTCDate(nextMonday.getUTCDate() + 7)

      start = monday.toISOString().slice(0, 10)
      end = nextMonday.toISOString().slice(0, 10)
    }

    if (reportPeriod === 'monthly') {
      start = `${year}-${String(month).padStart(2, '0')}-01`

      const nextMonth = new Date(Date.UTC(year, month, 1))
      end = nextMonth.toISOString().slice(0, 10)
    }

    if (reportPeriod === 'yearly') {
      start = `${year}-01-01`
      end = `${year + 1}-01-01`
    }

    return { start, end }
  }

  const reportRange = getReportRange()

  const reportOrders = completedOrders.filter(order => {
    const orderDate = getJakartaDate(order.created_at)

    return (
      orderDate >= reportRange.start &&
      orderDate < reportRange.end
    )
  })

  const reportRows = reportOrders.flatMap(order =>
    (order.order_items || []).map(item => ({
      id: `${order.id}-${item.id}`,
      orderId: order.id,
      date: order.created_at,
      product: item.product_name,
      quantity: item.quantity,
      price: item.price,
      subtotal: item.subtotal,
      paymentMethod: (
        order.payment_method ||
        order.payments?.[0]?.payment_method ||
        '-'
      ),
      paymentStatus: order.payment_status || 'unpaid'
    }))
  )

  const totalSales = reportOrders.reduce(
    (total, order) => total + Number(order.subtotal || 0),
    0
  )

  const paidSales = reportOrders
    .filter(order => order.payment_status === 'paid')
    .reduce(
      (total, order) => total + Number(order.subtotal || 0),
      0
    )

  const unpaidSales = totalSales - paidSales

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

      {/* STATISTIK ADMINISTRASI */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: '16px',
          margin: '22px 0 28px'
        }}
      >
        {/* TOTAL PRODUK */}
        <div
          style={{
            background: '#fff',
            border: '1px solid #eadfe1',
            borderRadius: '14px',
            padding: '20px',
            boxShadow: '0 3px 12px rgba(0,0,0,0.04)'
          }}
        >
          <div style={{ fontSize: '25px', marginBottom: '12px' }}>
            📦
          </div>
          <p style={{ color: '#777', margin: '0 0 8px', fontSize: '13px' }}>
            Total Produk
          </p>
          <strong style={{ fontSize: '25px', color: '#781f35' }}>
            {totalProducts}
          </strong>
        </div>

        {/* TOTAL OMZET */}
        <div
          style={{
            background: '#fff',
            border: '1px solid #eadfe1',
            borderRadius: '14px',
            padding: '20px',
            boxShadow: '0 3px 12px rgba(0,0,0,0.04)'
          }}
        >
          <div style={{ fontSize: '25px', marginBottom: '12px' }}>
            💰
          </div>
          <p style={{ color: '#777', margin: '0 0 8px', fontSize: '13px' }}>
            Total Omzet
          </p>
          <strong style={{ fontSize: '21px', color: '#47734e' }}>
            {formatRupiah(totalRevenue)}
          </strong>
          <p style={{ color: '#999', fontSize: '11px', margin: '8px 0 0' }}>
            Dari pesanan yang sudah lunas
          </p>
        </div>
      </div>

      {loading ? (
        <p className="admin-empty-message">Memuat pesanan...</p>
      ) : activeOrders.length === 0 ? (
        <p className="admin-empty-message">
          Tidak ada pesanan aktif saat ini.
        </p>
      ) : (
        <div className="admin-order-list">
          {activeOrders.map(order => {
            const payments = order.payments || []
            const shipments = order.shipments || []

            return (
              <article className="admin-order-card" key={order.id}>
                <div className="admin-order-header">
                  <div>
                    <h3>
                      {order.order_number || `Pesanan #${order.id}`}
                    </h3>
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
                  <p>
                    Biaya pengiriman: {formatRupiah(order.delivery_fee)}
                  </p>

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
                      <p>Metode: {payment.payment_method}</p>
                      <p>Nominal: {formatRupiah(payment.amount)}</p>
                      <p>Status: {payment.payment_status}</p>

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

      {/* LAPORAN ADMINISTRASI */}
      <section
        style={{
          marginTop: '35px',
          padding: '20px',
          background: '#fff',
          borderRadius: '14px',
          border: '1px solid #eadfda'
        }}
      >
        <div style={{ marginBottom: '20px' }}>
          <h2 style={{ marginBottom: '6px' }}>Laporan Penjualan</h2>
          <p style={{ color: '#777', margin: 0 }}>
            Rekap pesanan yang sudah selesai.
          </p>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '20px'
          }}
        >
          <div className="admin-field" style={{ flex: '1 1 180px' }}>
            <label>Periode Laporan</label>

            <select
              value={reportPeriod}
              onChange={e => setReportPeriod(e.target.value)}
            >
              <option value="daily">Harian</option>
              <option value="weekly">Mingguan</option>
              <option value="monthly">Bulanan</option>
              <option value="yearly">Tahunan</option>
            </select>
          </div>

          <div className="admin-field" style={{ flex: '1 1 180px' }}>
            <label>Pilih Tanggal Acuan</label>

            <input
              type="date"
              value={reportDate}
              onChange={e => setReportDate(e.target.value)}
            />
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: '12px',
            marginBottom: '20px'
          }}
        >
          <div style={{
            background: '#fbf5ef',
            padding: '15px',
            borderRadius: '10px'
          }}>
            <p style={{ margin: '0 0 8px', color: '#777' }}>
              Total Subtotal
            </p>
            <strong>{formatRupiah(totalSales)}</strong>
          </div>

          <div style={{
            background: '#edf8ef',
            padding: '15px',
            borderRadius: '10px'
          }}>
            <p style={{ margin: '0 0 8px', color: '#47734e' }}>
              Sudah Dibayar
            </p>
            <strong>{formatRupiah(paidSales)}</strong>
          </div>

          <div style={{
            background: '#fff4e8',
            padding: '15px',
            borderRadius: '10px'
          }}>
            <p style={{ margin: '0 0 8px', color: '#94652e' }}>
              Belum Dibayar
            </p>
            <strong>{formatRupiah(unpaidSales)}</strong>
          </div>
        </div>

        <p style={{ color: '#777', fontSize: '13px' }}>
          Periode: {formatReportDate(reportRange.start)} sampai{' '}
          {formatReportDate(
            new Date(
              new Date(`${reportRange.end}T00:00:00Z`).getTime() - 86400000
            )
          )}
        </p>

        <div style={{ overflowX: 'auto', width: '100%' }}>
          <table
            style={{
              width: '100%',
              minWidth: '750px',
              borderCollapse: 'collapse',
              fontSize: '13px'
            }}
          >
            <thead>
              <tr style={{ background: '#f7eee9', textAlign: 'left' }}>
                {[
                  'No.',
                  'Tanggal Pesanan',
                  'Nama Produk',
                  'Jumlah',
                  'Harga',
                  'Metode Pembayaran',
                  'Status Pembayaran'
                ].map(title => (
                  <th
                    key={title}
                    style={{
                      padding: '12px 10px',
                      borderBottom: '1px solid #eadfda'
                    }}
                  >
                    {title}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {reportRows.length === 0 ? (
                <tr>
                  <td
                    colSpan="7"
                    style={{
                      padding: '20px',
                      textAlign: 'center',
                      color: '#888'
                    }}
                  >
                    Belum ada penjualan selesai pada periode ini.
                  </td>
                </tr>
              ) : (
                reportRows.map((row, index) => {
                  const method = String(row.paymentMethod).toLowerCase()
                  const isCOD = method === 'cod'
                  const isQRIS = method === 'qris'

                  return (
                    <tr key={row.id}>
                      <td style={{ padding: '12px 10px', borderBottom: '1px solid #eee' }}>
                        {index + 1}
                      </td>

                      <td style={{ padding: '12px 10px', borderBottom: '1px solid #eee' }}>
                        {formatDate(row.date)}
                      </td>

                      <td style={{ padding: '12px 10px', borderBottom: '1px solid #eee' }}>
                        {row.product}
                      </td>

                      <td style={{ padding: '12px 10px', borderBottom: '1px solid #eee' }}>
                        {row.quantity}
                      </td>

                      <td style={{ padding: '12px 10px', borderBottom: '1px solid #eee' }}>
                        {formatRupiah(row.price)}
                      </td>

                      <td style={{ padding: '12px 10px', borderBottom: '1px solid #eee' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '6px 12px',
                            borderRadius: '20px',
                            fontSize: '12px',
                            fontWeight: '600',
                            background: isCOD
                              ? '#e8f3ff'
                              : isQRIS
                                ? '#f1eaff'
                                : '#f2f2f2',
                            color: isCOD
                              ? '#2672bd'
                              : isQRIS
                                ? '#7950b5'
                                : '#555'
                          }}
                        >
                          {String(row.paymentMethod).toUpperCase()}
                        </span>
                      </td>

                      <td style={{ padding: '12px 10px', borderBottom: '1px solid #eee' }}>
                        <select
                          value={row.paymentStatus === 'paid' ? 'paid' : 'unpaid'}
                          onChange={e =>
                            updateReportPaymentStatus(row.orderId, e.target.value)
                          }
                          style={{
                            padding: '8px 12px',
                            borderRadius: '20px',
                            border: '1px solid transparent',
                            background: row.paymentStatus === 'paid'
                              ? '#edf8ef'
                              : '#fff4e8',
                            color: row.paymentStatus === 'paid'
                              ? '#47734e'
                              : '#94652e',
                            fontWeight: '600',
                            cursor: 'pointer',
                            fontSize: '12px'
                          }}
                        >
                          <option value="unpaid">Belum Lunas</option>
                          <option value="paid">Sudah Lunas</option>
                        </select>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>

            {reportRows.length > 0 && (
              <tfoot>
                <tr style={{ background: '#fbf5ef' }}>
                  <td
                    colSpan="3"
                    style={{ padding: '14px 10px', fontWeight: 'bold' }}
                  >
                    Total Produk Terjual
                  </td>

                  <td style={{ padding: '14px 10px', fontWeight: 'bold' }}>
                    {reportRows.reduce(
                      (total, row) => total + Number(row.quantity || 0),
                      0
                    )}
                  </td>

                  <td
                    colSpan="3"
                    style={{ padding: '14px 10px', fontWeight: 'bold' }}
                  >
                    Subtotal: {formatRupiah(
                      reportRows.reduce(
                        (total, row) => total + Number(row.subtotal || 0),
                        0
                      )
                    )}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        <p style={{ marginTop: '15px', fontSize: '12px', color: '#888' }}>
          Laporan hanya menghitung pesanan berstatus selesai.
          Total sudah dibayar dan belum dibayar ditampilkan terpisah.
        </p>
      </section>

    </section>
  )
}

export default AdminOrders
