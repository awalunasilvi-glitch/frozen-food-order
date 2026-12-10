
import React, { useEffect, useState, useRef } from 'react'
import { supabase } from './supabase'
import Auth from './Auth'
import Admin from './Admin'
import html2canvas from 'html2canvas'
import './App.css'

// QR ilustrasi, bukan QRIS sungguhan
function SimulatedQrCode() {
  const size = 21

  function isFinderCell(x, y, startX, startY) {
    const dx = x - startX
    const dy = y - startY

    if (dx < 0 || dx > 6 || dy < 0 || dy > 6) return null

    return (
      dx === 0 || dx === 6 ||
      dy === 0 || dy === 6 ||
      (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4)
    )
  }

  function isDark(x, y) {
    const finders = [
      isFinderCell(x, y, 0, 0),
      isFinderCell(x, y, 14, 0),
      isFinderCell(x, y, 0, 14)
    ]

    const finder = finders.find(value => value !== null)

    if (finder !== undefined) return finder

    return ((x * 7 + y * 11 + x * y * 3) % 7) < 3
  }

  return (
    <svg
      viewBox="0 0 210 210"
      width="210"
      height="210"
      role="img"
      aria-label="Ilustrasi QR pembayaran simulasi"
    >
      <rect width="210" height="210" fill="white" />

      {Array.from({ length: size * size }, (_, index) => {
        const x = index % size
        const y = Math.floor(index / size)

        return isDark(x, y) ? (
          <rect
            key={index}
            x={x * 10}
            y={y * 10}
            width="10"
            height="10"
            fill="#222"
          />
        ) : null
      })}
    </svg>
  )
}

function App() {
  const [session, setSession] = useState(null)
  const [checkingSession, setCheckingSession] = useState(true)

  const [userRole, setUserRole] = useState(null)
  const [checkingRole, setCheckingRole] = useState(true)
  const [showAdmin, setShowAdmin] = useState(false)

  const [products, setProducts] = useState([])
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [productError, setProductError] = useState('')

  // Daftar produk yang dipilih untuk dipesan
  const [selectedItems, setSelectedItems] = useState([])

  // Jumlah produk sementara
  const [productQuantities, setProductQuantities] = useState({})

  // Menentukan produk yang sedang dipilih jumlahnya
  const [activeProductId, setActiveProductId] = useState(null)

  const [metodePengambilan, setMetodePengambilan] = useState('')
  const [metodePembayaran, setMetodePembayaran] = useState('')
  const [namaPenerima, setNamaPenerima] = useState('')
  const [nomorWhatsApp, setNomorWhatsApp] = useState('')
  const [alamatPengiriman, setAlamatPengiriman] = useState('')
  const [catatan, setCatatan] = useState('')

  const [submittingOrder, setSubmittingOrder] = useState(false)
  const [simulatingPayment, setSimulatingPayment] = useState(false)
  const [downloadingReceipt, setDownloadingReceipt] = useState(false)
  const [orderSuccess, setOrderSuccess] = useState(null)

  const receiptRef = useRef(null)

  // Memeriksa sesi login
  useEffect(() => {
    async function checkSession() {
      const { data } = await supabase.auth.getSession()
      setSession(data.session)
      setCheckingSession(false)
    }

    checkSession()

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => subscription.unsubscribe()
  }, [])

  // Memeriksa role pengguna
  useEffect(() => {
    async function fetchUserRole() {
      if (!session?.user?.id) {
        setUserRole(null)
        setCheckingRole(false)
        setShowAdmin(false)
        return
      }

      setCheckingRole(true)

      const { data, error } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', session.user.id)
        .single()

      if (error) {
        console.error('Gagal mengambil role:', error.message)
        setUserRole(null)
      } else {
        setUserRole(data.role)
        setShowAdmin(data.role === 'admin')
      }

      setCheckingRole(false)
    }

    fetchUserRole()
  }, [session])

  // Mengambil produk dari Supabase
  useEffect(() => {
    async function fetchProducts() {
      setLoadingProducts(true)
      setProductError('')

      const { data, error } = await supabase
        .from('products')
        .select('id, name, description, price, stock, image_url, is_available')
        .eq('is_available', true)
        .order('created_at', { ascending: true })

      if (error) {
        setProductError(error.message)
      } else {
        setProducts(data || [])
      }

      setLoadingProducts(false)
    }

    fetchProducts()
  }, [])

  // Logout
  async function handleLogout() {
    const { error } = await supabase.auth.signOut()

    if (error) {
      alert(error.message)
      return
    }

    setSelectedItems([])
    setProductQuantities({})
    setActiveProductId(null)
    setOrderSuccess(null)
    alert('Kamu berhasil logout.')
  }

  // Membuka pilihan jumlah setelah klik Beli Sekarang
  function handleBuyNow(product) {
    if (product.stock <= 0) {
      alert('Maaf, stok produk sedang habis.')
      return
    }

    setProductQuantities(previous => ({
      ...previous,
      [product.id]: 0
    }))

    setActiveProductId(product.id)
  }

  // Mengubah jumlah produk
  function changeProductQuantity(product, change) {
    const currentQuantity = productQuantities[product.id] ?? 0
    const newQuantity = currentQuantity + change

    if (newQuantity < 0) return

    if (newQuantity > product.stock) {
      alert('Jumlah pembelian sudah mencapai batas stok.')
      return
    }

    setProductQuantities(previous => ({
      ...previous,
      [product.id]: newQuantity
    }))
  }

  // Menambahkan produk ke Form Pemesanan
  function handleAddToOrder(product) {
    const quantity = productQuantities[product.id] ?? 0

    if (quantity <= 0) {
      alert('Silakan tentukan jumlah produk terlebih dahulu.')
      return
    }

    if (quantity > product.stock) {
      alert('Jumlah pembelian melebihi stok yang tersedia.')
      return
    }

    setSelectedItems(previous => {
      const existingProduct = previous.find(
        item => item.id === product.id
      )

      if (existingProduct) {
        return previous.map(item =>
          item.id === product.id
            ? { ...product, quantity }
            : item
        )
      }

      return [
        ...previous,
        { ...product, quantity }
      ]
    })

    setActiveProductId(null)
    setOrderSuccess(null)

    setTimeout(() => {
      document.getElementById('checkout')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      })
    }, 100)
  }

  // Menghitung total belanja
  const totalBelanja = selectedItems.reduce((total, item) => {
    return total + Number(item.price) * item.quantity
  }, 0)

  // Biaya pengiriman sementara Rp0
  const biayaPengiriman = 0

  // Total pembayaran
  const totalPembayaran = totalBelanja + biayaPengiriman

  // Membuat pesanan ke Supabase
  async function handleCheckout(e) {
    e.preventDefault()

    if (selectedItems.length === 0) {
      alert('Silakan pilih produk terlebih dahulu.')
      return
    }

    if (!namaPenerima.trim() || !nomorWhatsApp.trim()) {
      alert('Nama dan nomor WhatsApp wajib diisi.')
      return
    }

    if (!metodePengambilan || !metodePembayaran) {
      alert('Silakan pilih metode pengambilan dan pembayaran.')
      return
    }

    if (
      metodePengambilan === 'delivery' &&
      !alamatPengiriman.trim()
    ) {
      alert('Alamat pengiriman wajib diisi.')
      return
    }

    setSubmittingOrder(true)
    setOrderSuccess(null)

    const receiptData = {
      customer_name: namaPenerima.trim(),
      phone: nomorWhatsApp.trim(),
      delivery_method: metodePengambilan,
      delivery_address: alamatPengiriman.trim(),
      payment_method: metodePembayaran,
      notes: catatan.trim(),
      items: selectedItems.map(item => ({
        id: item.id,
        name: item.name,
        price: Number(item.price),
        quantity: item.quantity,
        subtotal: Number(item.price) * item.quantity
      })),
      subtotal: totalBelanja,
      delivery_fee: biayaPengiriman,
      created_at: new Date().toISOString()
    }

    const items = selectedItems.map(item => ({
      product_id: item.id,
      quantity: item.quantity
    }))

    const { data, error } = await supabase.rpc('checkout_order', {
      p_items: items,
      p_recipient_name: namaPenerima.trim(),
      p_phone: nomorWhatsApp.trim(),
      p_delivery_method: metodePengambilan,
      p_delivery_address: alamatPengiriman.trim(),
      p_payment_method: metodePembayaran,
      p_notes: catatan.trim() || null
    })

    setSubmittingOrder(false)

    if (error) {
      alert('Pesanan gagal dibuat: ' + error.message)
      return
    }

    setOrderSuccess({
      ...data,
      payment_method: metodePembayaran,
      payment_status: 'unpaid',
      receipt: {
        ...receiptData,
        total_amount: Number(data.total_amount ?? totalPembayaran),
        order_number: data.order_number
      }
    })

    // Mengosongkan pilihan produk dan formulir
    setSelectedItems([])
    setProductQuantities({})
    setActiveProductId(null)
    setNamaPenerima('')
    setNomorWhatsApp('')
    setAlamatPengiriman('')
    setMetodePengambilan('')
    setMetodePembayaran('')
    setCatatan('')

    // Memperbarui stok produk
    const { data: updatedProducts, error: productFetchError } =
      await supabase
        .from('products')
        .select('id, name, description, price, stock, image_url, is_available')
        .eq('is_available', true)
        .order('created_at', { ascending: true })

    if (!productFetchError) {
      setProducts(updatedProducts || [])
    }
  }

  // Simulasi pembayaran QRIS
  async function handleSimulateQrisPayment() {
    const orderId = orderSuccess?.order_id ?? orderSuccess?.id

    if (!orderId) {
      alert('ID pesanan tidak ditemukan. Silakan periksa hasil checkout.')
      return
    }

    setSimulatingPayment(true)

    const { error } = await supabase.rpc('simulate_qris_payment', {
      p_order_id: orderId
    })

    setSimulatingPayment(false)

    if (error) {
      alert('Simulasi pembayaran gagal: ' + error.message)
      return
    }

    setOrderSuccess(previous => ({
      ...previous,
      payment_status: 'paid'
    }))

    alert('Simulasi pembayaran berhasil!')
  }

  // Mengunduh bukti pesanan sebagai PNG
  async function downloadReceipt() {
    if (!receiptRef.current) return

    try {
      setDownloadingReceipt(true)

      const canvas = await html2canvas(receiptRef.current, {
        backgroundColor: '#ffffff',
        scale: 2,
        useCORS: true
      })

      const image = canvas.toDataURL('image/png')
      const link = document.createElement('a')

      link.download = `Bukti-Pesanan-${orderSuccess.receipt.order_number || 'Frozen-Food'}.png`
      link.href = image
      link.click()
    } catch (error) {
      console.error('Gagal mengunduh bukti pesanan:', error)
      alert('Bukti pesanan gagal disimpan. Silakan coba lagi.')
    } finally {
      setDownloadingReceipt(false)
    }
  }

  // Kembali ke beranda
  function backToHome() {
    setOrderSuccess(null)
    setSelectedItems([])
    setProductQuantities({})
    setActiveProductId(null)
    setNamaPenerima('')
    setNomorWhatsApp('')
    setAlamatPengiriman('')
    setMetodePengambilan('')
    setMetodePembayaran('')
    setCatatan('')

    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    })
  }

  function formatRupiah(value) {
    return `Rp${Number(value || 0).toLocaleString('id-ID')}`
  }

  function formatDate(value) {
    return new Date(value).toLocaleString('id-ID', {
      dateStyle: 'long',
      timeStyle: 'short'
    })
  }

  // Memeriksa sesi
  if (checkingSession) {
    return <div className="auth-container">Memeriksa akun...</div>
  }

  // Jika belum login
  if (!session) {
    return <Auth />
  }

  // Memeriksa role
  if (checkingRole) {
    return <div className="auth-container">Memeriksa hak akses...</div>
  }

  // Dashboard admin
  if (userRole === 'admin' && showAdmin) {
    return <Admin onBack={() => setShowAdmin(false)} />
  }

  // Jika role gagal dibaca
  if (!userRole) {
    return (
      <div className="auth-container">
        Gagal memeriksa hak akses akun.
        Silakan refresh halaman atau login kembali.
      </div>
    )
  }

  const isWaitingForQris =
    orderSuccess?.payment_method === 'qris' &&
    orderSuccess?.payment_status !== 'paid'

  return (
    <div className="app">

      {/* HEADER */}
      <header className="navbar">
        <h2 className="logo">Frozen Food Order</h2>

        <nav>
          <a href="#beranda">Beranda</a>
          <a href="#produk">Produk</a>
          <a href="#tentang">Tentang Kami</a>
          <a href="#kontak">Kontak</a>
        </nav>

        <div className="navbar-actions">
          {userRole === 'admin' && (
            <button
              className="cart-button"
              onClick={() => setShowAdmin(true)}
            >
              Dashboard Admin
            </button>
          )}

          <button
            className="logout-button"
            onClick={handleLogout}
          >
            <span>↪</span> Logout
          </button>
        </div>
      </header>

      {/* BERANDA */}
      <section id="beranda" className="welcome">
        <div className="banner-content">
          <div>
            <span className="banner-label">FROZEN FOOD STORE</span>
            <h1>Praktis, Lezat, dan Selalu Siap!</h1>
            <p>
              Temukan berbagai pilihan frozen food favorit
              untuk melengkapi hidangan keluarga.
            </p>
            <a href="#produk" className="banner-button">
              Lihat Produk
            </a>
          </div>

          <div className="banner-icon">🥟</div>
        </div>
      </section>

      {/* PRODUK */}
      <section id="produk">
        <h2>Produk Kami</h2>

        {loadingProducts ? (
          <p>Memuat produk...</p>
        ) : productError ? (
          <p>Gagal mengambil produk: {productError}</p>
        ) : products.length === 0 ? (
          <p>Belum ada produk yang tersedia.</p>
        ) : (
          <div className="product-list">
            {products.map(product => {
              const quantity = productQuantities[product.id] ?? 0
              const isSelecting = activeProductId === product.id

              return (
                <div className="product-card" key={product.id}>
                  <img
                    src={product.image_url || '/images/placeholder.jpg'}
                    alt={product.name}
                  />

                  <h3>{product.name}</h3>
                  <p>{product.description}</p>

                  <p className="price">
                    {formatRupiah(product.price)}
                  </p>

                  <p>Stok: {product.stock}</p>

                  {/* PILIHAN JUMLAH MUNCUL SETELAH KLIK BELI */}
                  {isSelecting ? (
                    <>
                      <div className="quantity-control">
                        <button
                          type="button"
                          onClick={() => changeProductQuantity(product, -1)}
                          disabled={quantity <= 0}
                        >
                          −
                        </button>

                        <span>{quantity}</span>

                        <button
                          type="button"
                          onClick={() => changeProductQuantity(product, 1)}
                          disabled={quantity >= product.stock}
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddToOrder(product)}
                        disabled={quantity <= 0}
                      >
                        Tambahkan ke Pesanan
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleBuyNow(product)}
                      disabled={product.stock <= 0}
                    >
                      {product.stock <= 0
                        ? 'Stok Habis'
                        : 'Beli Sekarang'}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* FORM PEMESANAN - TETAP SEPERTI SEMULA */}
      <section id="checkout">
        <h2>Form Pemesanan</h2>

        {selectedItems.length === 0 && !orderSuccess && (
          <p>Silakan pilih produk terlebih dahulu pada halaman Produk.</p>
        )}

        {/* DAFTAR PRODUK YANG DIPILIH */}
        {selectedItems.length > 0 && (
          <div className="selected-order">
            <h3>Produk yang Dipesan</h3>

            {selectedItems.map(item => (
              <div
                key={item.id}
                className="checkout-total-row"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '12px',
                  marginBottom: '12px'
                }}
              >
                <span>
                  {item.name} × {item.quantity}
                </span>

                <strong>
                  {formatRupiah(Number(item.price) * item.quantity)}
                </strong>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleCheckout}>
          <label>Nama Lengkap</label>
          <input
            type="text"
            placeholder="Masukkan nama lengkap"
            value={namaPenerima}
            onChange={e => setNamaPenerima(e.target.value)}
            required
          />

          <label>Nomor WhatsApp</label>
          <input
            type="tel"
            placeholder="Contoh: 081234567890"
            value={nomorWhatsApp}
            onChange={e => setNomorWhatsApp(e.target.value)}
            required
          />

          <label>Metode Pengambilan</label>
          <select
            value={metodePengambilan}
            onChange={e => setMetodePengambilan(e.target.value)}
            required
          >
            <option value="">Pilih metode pengambilan</option>
            <option value="delivery">Diantar</option>
            <option value="pickup">Ambil Sendiri</option>
          </select>

          {metodePengambilan === 'delivery' && (
            <>
              <label>Alamat Pengiriman</label>
              <textarea
                placeholder="Masukkan alamat lengkap"
                value={alamatPengiriman}
                onChange={e => setAlamatPengiriman(e.target.value)}
                required
              />
            </>
          )}

          <label>Catatan Pesanan (Opsional)</label>
          <textarea
            placeholder="Tambahkan catatan jika diperlukan"
            value={catatan}
            onChange={e => setCatatan(e.target.value)}
          />

          <label>Metode Pembayaran</label>
          <select
            value={metodePembayaran}
            onChange={e => setMetodePembayaran(e.target.value)}
            required
          >
            <option value="">Pilih metode pembayaran</option>
            <option value="cod">COD</option>
            <option value="qris">QRIS (Simulasi)</option>
          </select>

          {/* SUBTOTAL DAN TOTAL */}
          <div className="checkout-total">
            <div className="checkout-total-row">
              <span>Subtotal</span>
              <strong>{formatRupiah(totalBelanja)}</strong>
            </div>

            <div className="checkout-total-row">
              <span>Biaya Pengiriman</span>
              <strong>{formatRupiah(biayaPengiriman)}</strong>
            </div>

            <div className="checkout-total-row checkout-grand-total">
              <strong>Total Pembayaran</strong>
              <strong>{formatRupiah(totalPembayaran)}</strong>
            </div>
          </div>

          <button
            type="submit"
            disabled={submittingOrder || selectedItems.length === 0}
          >
            {submittingOrder ? 'Menyimpan Pesanan...' : 'Buat Pesanan'}
          </button>
        </form>

        {/* HASIL CHECKOUT */}
        {orderSuccess && (
          <div className="order-success">
            <h3>Pesanan Berhasil Dibuat!</h3>

            <p>
              Nomor Pesanan:{' '}
              <strong>{orderSuccess.receipt?.order_number}</strong>
            </p>

            <p>
              Total Pembayaran:{' '}
              <strong>
                {formatRupiah(orderSuccess.receipt?.total_amount)}
              </strong>
            </p>

            {/* QRIS SIMULASI */}
            {isWaitingForQris && (
              <div
                style={{
                  marginTop: '24px',
                  padding: '20px',
                  background: '#fff',
                  border: '1px solid #eadde0',
                  borderRadius: '14px',
                  textAlign: 'center'
                }}
              >
                <h3 style={{ marginTop: 0 }}>Pembayaran QRIS</h3>

                <p style={{
                  color: '#781f35',
                  fontWeight: 'bold',
                  fontSize: '12px',
                  letterSpacing: '1px'
                }}>
                  SIMULASI PEMBAYARAN
                </p>

                <h2 style={{ color: '#781f35' }}>
                  {formatRupiah(orderSuccess.receipt?.total_amount)}
                </h2>

                <div style={{
                  display: 'inline-block',
                  padding: '12px',
                  background: '#fff',
                  border: '1px solid #eee',
                  borderRadius: '8px'
                }}>
                  <SimulatedQrCode />
                </div>

                <p style={{ fontSize: '13px', color: '#777' }}>
                  QR ini hanya ilustrasi dan tidak dapat dipindai
                  untuk pembayaran sungguhan.
                </p>

                <p style={{ fontSize: '13px', color: '#a15b00' }}>
                  Status: Menunggu simulasi pembayaran
                </p>

                <button
                  type="button"
                  onClick={handleSimulateQrisPayment}
                  disabled={simulatingPayment}
                  style={{ marginTop: '10px' }}
                >
                  {simulatingPayment
                    ? 'Memproses...'
                    : 'Simulasikan Pembayaran Berhasil'}
                </button>
              </div>
            )}

            {/* BUKTI PESANAN */}
            {!isWaitingForQris && (
              <>
                <div
                  ref={receiptRef}
                  style={{
                    maxWidth: '520px',
                    margin: '24px auto',
                    padding: '28px',
                    background: '#ffffff',
                    color: '#332b29',
                    border: '1px solid #eadde0',
                    borderRadius: '14px',
                    textAlign: 'left'
                  }}
                >
                  <div style={{
                    textAlign: 'center',
                    borderBottom: '2px dashed #d8c5c9',
                    paddingBottom: '18px',
                    marginBottom: '18px'
                  }}>
                    <h2 style={{
                      color: '#781f35',
                      margin: '0 0 6px'
                    }}>
                      Frozen Food Order
                    </h2>

                    <p style={{ margin: 0, fontSize: '13px' }}>
                      Bukti Pemesanan
                    </p>

                    <h3 style={{
                      color: '#216b35',
                      marginBottom: 0
                    }}>
                      PESANAN BERHASIL
                    </h3>
                  </div>

                  <div style={{ fontSize: '13px', lineHeight: 1.8 }}>
                    <p>
                      <strong>Nomor Pesanan:</strong><br />
                      {orderSuccess.receipt?.order_number}
                    </p>

                    <p>
                      <strong>Tanggal:</strong><br />
                      {formatDate(orderSuccess.receipt?.created_at)}
                    </p>

                    <p>
                      <strong>Nama Penerima:</strong><br />
                      {orderSuccess.receipt?.customer_name}
                    </p>

                    <p>
                      <strong>Nomor WhatsApp:</strong><br />
                      {orderSuccess.receipt?.phone}
                    </p>

                    <p>
                      <strong>Metode Pengambilan:</strong><br />
                      {orderSuccess.receipt?.delivery_method === 'delivery'
                        ? 'Diantar'
                        : 'Ambil Sendiri'}
                    </p>

                    {orderSuccess.receipt?.delivery_method === 'delivery' && (
                      <p>
                        <strong>Alamat Pengiriman:</strong><br />
                        {orderSuccess.receipt?.delivery_address}
                      </p>
                    )}

                    <p>
                      <strong>Metode Pembayaran:</strong><br />
                      {orderSuccess.receipt?.payment_method === 'qris'
                        ? 'QRIS (Simulasi)'
                        : 'COD'}
                    </p>
                  </div>

                  <div style={{
                    borderTop: '1px dashed #d8c5c9',
                    borderBottom: '1px dashed #d8c5c9',
                    padding: '14px 0',
                    margin: '14px 0'
                  }}>
                    <strong>Detail Produk</strong>

                    {orderSuccess.receipt?.items?.map((item, index) => (
                      <div
                        key={index}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: '12px',
                          fontSize: '13px',
                          marginTop: '12px'
                        }}
                      >
                        <span>
                          {item.name} × {item.quantity}
                        </span>

                        <strong>{formatRupiah(item.subtotal)}</strong>
                      </div>
                    ))}
                  </div>

                  <div style={{ fontSize: '13px', lineHeight: 2 }}>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between'
                    }}>
                      <span>Subtotal</span>
                      <strong>
                        {formatRupiah(orderSuccess.receipt?.subtotal)}
                      </strong>
                    </div>

                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between'
                    }}>
                      <span>Biaya Pengiriman</span>
                      <strong>
                        {formatRupiah(orderSuccess.receipt?.delivery_fee)}
                      </strong>
                    </div>

                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      borderTop: '1px solid #eadde0',
                      paddingTop: '10px',
                      marginTop: '8px',
                      fontSize: '16px',
                      color: '#781f35'
                    }}>
                      <strong>Total</strong>
                      <strong>
                        {formatRupiah(orderSuccess.receipt?.total_amount)}
                      </strong>
                    </div>
                  </div>

                  <div style={{
                    marginTop: '18px',
                    padding: '12px',
                    background: '#f8f1f2',
                    borderRadius: '8px',
                    textAlign: 'center',
                    fontSize: '13px'
                  }}>
                    <strong>Status Pesanan:</strong> Menunggu Konfirmasi
                    <br />

                    <strong>Status Pembayaran:</strong>{' '}
                    {orderSuccess.payment_method === 'qris'
                      ? 'Lunas (Simulasi)'
                      : 'Bayar saat pesanan diterima'}
                  </div>

                  {orderSuccess.receipt?.notes && (
                    <p style={{
                      fontSize: '13px',
                      marginTop: '14px'
                    }}>
                      <strong>Catatan:</strong>{' '}
                      {orderSuccess.receipt.notes}
                    </p>
                  )}

                  <p style={{
                    textAlign: 'center',
                    fontSize: '12px',
                    color: '#777',
                    marginTop: '22px',
                    marginBottom: 0
                  }}>
                    Terima kasih telah memesan di Frozen Food Order.
                  </p>
                </div>

                <div className="receipt-actions">
                  <button
                    type="button"
                    className="receipt-download-button"
                    onClick={downloadReceipt}
                    disabled={downloadingReceipt}
                  >
                    <span>↓</span>
                    {downloadingReceipt
                      ? 'Menyiapkan Gambar...'
                      : 'Simpan Bukti Pesanan'}
                  </button>

                  <button
                    type="button"
                    className="receipt-home-button"
                    onClick={backToHome}
                  >
                    <span>⌂</span>
                    Kembali ke Beranda
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* TENTANG KAMI */}
      <section id="tentang">
        <h2>Tentang Kami</h2>
        <p>
          Menyediakan berbagai pilihan frozen food
          untuk kebutuhan keluarga.
        </p>
      </section>

      {/* KONTAK */}
      <section id="kontak">
        <h2>Hubungi Kami</h2>
        <p>
          Silakan hubungi kami untuk informasi dan pemesanan.
        </p>
      </section>

    </div>
  )
}

export default App
