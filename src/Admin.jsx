
import React, { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import './Admin.css'
import AdminOrders from './AdminOrders'

function Admin({ onBack }) {
  const [activeTab, setActiveTab] = useState('tambah')

  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [form, setForm] = useState({
    name: '',
    description: '',
    price: '',
    stock: '',
    image_url: ''
  })

  const [editId, setEditId] = useState(null)
  const [imageFile, setImageFile] = useState(null)
  const [imagePreview, setImagePreview] = useState('')
  const fileInputRef = useRef(null)

  async function fetchProducts() {
    setLoading(true)

    const { data, error } = await supabase
      .from('products')
      .select('*')
      .order('created_at', { ascending: true })

    if (error) {
      alert('Gagal mengambil produk: ' + error.message)
    } else {
      setProducts(data || [])
    }

    setLoading(false)
  }

  useEffect(() => {
    fetchProducts()
  }, [])

  function handleChange(e) {
    const { name, value } = e.target
    setForm(prev => ({ ...prev, [name]: value }))
  }

  function handleImageChange(e) {
    const file = e.target.files?.[0]

    if (!file) return

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ]

    if (!allowedTypes.includes(file.type)) {
      alert('Format foto harus JPG, PNG, atau WEBP.')
      e.target.value = ''
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      alert('Ukuran foto maksimal 5 MB.')
      e.target.value = ''
      return
    }

    if (imagePreview.startsWith('blob:')) {
      URL.revokeObjectURL(imagePreview)
    }

    setImageFile(file)
    setImagePreview(URL.createObjectURL(file))
  }

  function resetForm() {
    if (imagePreview.startsWith('blob:')) {
      URL.revokeObjectURL(imagePreview)
    }

    setForm({
      name: '',
      description: '',
      price: '',
      stock: '',
      image_url: ''
    })

    setImageFile(null)
    setImagePreview('')
    setEditId(null)

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()

    if (saving) return

    const price = Number(form.price)
    const stock = Number(form.stock)

    if (!Number.isFinite(price) || price <= 0) {
      alert('Harga produk tidak valid.')
      return
    }

    if (!Number.isInteger(stock) || stock < 0) {
      alert('Stok produk harus berupa bilangan bulat minimal 0.')
      return
    }

    setSaving(true)

    let uploadedPath = null
    const isEditing = editId !== null

    try {
      let imageUrl = form.image_url.trim() || null

      if (imageFile) {
        const extensions = {
          'image/jpeg': 'jpg',
          'image/png': 'png',
          'image/webp': 'webp'
        }

        const extension = extensions[imageFile.type]
        const filePath = `products/${crypto.randomUUID()}.${extension}`

        const { error: uploadError } = await supabase.storage
          .from('product-images')
          .upload(filePath, imageFile, {
            cacheControl: '3600',
            contentType: imageFile.type,
            upsert: false
          })

        if (uploadError) throw uploadError

        uploadedPath = filePath

        const { data: publicData } = supabase.storage
          .from('product-images')
          .getPublicUrl(filePath)

        imageUrl = publicData.publicUrl
      }

      const productData = {
        name: form.name.trim(),
        description: form.description.trim(),
        price,
        stock,
        image_url: imageUrl
      }

      let result

      if (isEditing) {
        result = await supabase
          .from('products')
          .update(productData)
          .eq('id', editId)
          .select()
          .single()
      } else {
        result = await supabase
          .from('products')
          .insert([productData])
          .select()
          .single()
      }

      if (result.error) throw result.error

      if (!result.data) {
        throw new Error('Produk tidak ditemukan setelah disimpan.')
      }

      alert(
        isEditing
          ? 'Produk berhasil diperbarui!'
          : 'Produk berhasil ditambahkan!'
      )

      resetForm()
      await fetchProducts()

      if (isEditing) {
        setActiveTab('edit')
      } else {
        setActiveTab('tambah')
      }

    } catch (error) {
      console.error('Kesalahan penyimpanan produk:', error)

      if (uploadedPath) {
        await supabase.storage
          .from('product-images')
          .remove([uploadedPath])
      }

      alert('Gagal menyimpan produk: ' + error.message)

    } finally {
      setSaving(false)
    }
  }

  function handleEdit(product) {
    if (imagePreview.startsWith('blob:')) {
      URL.revokeObjectURL(imagePreview)
    }

    setEditId(product.id)

    setForm({
      name: product.name || '',
      description: product.description || '',
      price: String(product.price ?? ''),
      stock: String(product.stock ?? ''),
      image_url: product.image_url || ''
    })

    setImageFile(null)
    setImagePreview(product.image_url || '')

    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }

    setActiveTab('edit')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleDelete(id) {
    const confirmed = window.confirm(
      'Yakin ingin menghapus produk ini? Produk yang sudah masuk pesanan mungkin tidak bisa dihapus.'
    )

    if (!confirmed) return

    const { error } = await supabase
      .from('products')
      .delete()
      .eq('id', id)

    if (error) {
      alert('Gagal menghapus produk: ' + error.message)
    } else {
      alert('Produk berhasil dihapus!')
      await fetchProducts()
    }
  }

  async function toggleAvailability(product) {
    const { error } = await supabase
      .from('products')
      .update({ is_available: !product.is_available })
      .eq('id', product.id)

    if (error) {
      alert('Gagal mengubah status: ' + error.message)
    } else {
      await fetchProducts()
    }
  }

  function changeTab(tab) {
    if (tab === 'tambah' && editId !== null) {
      resetForm()
    }

    setActiveTab(tab)
  }

  function renderProductForm() {
    return (
      <section className="admin-form-card">
        <div className="admin-section-heading">
          <div>
            <h2>{editId !== null ? 'Edit Produk' : 'Tambah Produk'}</h2>
            <p>Lengkapi informasi produk di bawah ini.</p>
          </div>
        </div>

        <form className="admin-form" onSubmit={handleSubmit}>
          <div className="admin-field">
            <label htmlFor="product-name">Nama Produk</label>
            <input
              id="product-name"
              name="name"
              value={form.name}
              onChange={handleChange}
              placeholder="Contoh: Tahu Bakso"
              required
            />
          </div>

          <div className="admin-field">
            <label htmlFor="product-description">Deskripsi Produk</label>
            <textarea
              id="product-description"
              name="description"
              value={form.description}
              onChange={handleChange}
              placeholder="Tuliskan deskripsi produk..."
              rows="3"
              required
            />
          </div>

          <div className="admin-form-row">
            <div className="admin-field">
              <label htmlFor="product-price">Harga (Rp)</label>
              <input
                id="product-price"
                type="number"
                name="price"
                value={form.price}
                onChange={handleChange}
                min="1"
                step="1"
                placeholder="Contoh: 25000"
                required
              />
            </div>

            <div className="admin-field">
              <label htmlFor="product-stock">Stok Produk</label>
              <input
                id="product-stock"
                type="number"
                name="stock"
                value={form.stock}
                onChange={handleChange}
                min="0"
                step="1"
                placeholder="Contoh: 20"
                required
              />
            </div>
          </div>

          <div className="admin-field">
            <label htmlFor="product-image">Foto Produk</label>

            <input
              ref={fileInputRef}
              id="product-image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleImageChange}
              disabled={saving}
            />

            <small>
              Pilih foto dari galeri HP atau folder komputer.
              Format JPG, PNG, atau WEBP. Maksimal 5 MB.
            </small>

            {imagePreview && (
              <div style={{ marginTop: '12px' }}>
                <p style={{ marginBottom: '8px' }}>Preview Foto:</p>

                <img
                  src={imagePreview}
                  alt="Preview produk"
                  style={{
                    width: '180px',
                    height: '180px',
                    objectFit: 'cover',
                    borderRadius: '12px',
                    border: '1px solid #ddd'
                  }}
                />

                {imageFile && (
                  <p style={{ fontSize: '13px', marginTop: '6px' }}>
                    {imageFile.name}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="admin-form-actions">
            <button
              className="admin-primary-button"
              type="submit"
              disabled={saving}
            >
              {saving
                ? 'Menyimpan...'
                : editId !== null
                  ? 'Simpan Perubahan'
                  : '+ Tambah Produk'}
            </button>

            {editId !== null && (
              <button
                className="admin-cancel-button"
                type="button"
                onClick={resetForm}
                disabled={saving}
              >
                Batal Edit
              </button>
            )}
          </div>
        </form>
      </section>
    )
  }

  function renderProductList() {
    return (
      <section className="admin-products-section">
        <div className="admin-section-heading">
          <div>
            <h2>Daftar Produk</h2>
            <p>Produk yang tersimpan di database toko.</p>
          </div>

          <span className="admin-product-count">
            {products.length} Produk
          </span>
        </div>

        {loading ? (
          <p className="admin-empty-message">Memuat produk...</p>
        ) : products.length === 0 ? (
          <p className="admin-empty-message">Belum ada produk.</p>
        ) : (
          <div className="admin-product-grid">
            {products.map(product => (
              <article className="admin-product-card" key={product.id}>
                {product.image_url ? (
                  <img
                    className="admin-product-image"
                    src={product.image_url}
                    alt={product.name}
                  />
                ) : (
                  <div className="admin-no-image">Tidak ada foto</div>
                )}

                <div className="admin-product-content">
                  <div className="admin-product-title-row">
                    <h3>{product.name}</h3>

                    <span className={
                      product.is_available
                        ? 'admin-status available'
                        : 'admin-status unavailable'
                    }>
                      {product.is_available ? 'Tersedia' : 'Nonaktif'}
                    </span>
                  </div>

                  <p className="admin-product-description">
                    {product.description}
                  </p>

                  <p className="admin-product-price">
                    Rp{Number(product.price).toLocaleString('id-ID')}
                  </p>

                  <p className="admin-product-stock">
                    Stok: {product.stock}
                  </p>

                  <div className="admin-product-actions">
                    <button
                      className="admin-edit-button"
                      onClick={() => handleEdit(product)}
                    >
                      Edit
                    </button>

                    <button
                      className="admin-toggle-button"
                      onClick={() => toggleAvailability(product)}
                    >
                      {product.is_available ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>

                    <button
                      className="admin-delete-button"
                      onClick={() => handleDelete(product.id)}
                    >
                      Hapus
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    )
  }

  return (
    <main className="admin-page">
      <div className="admin-container">

        <header className="admin-header">
          <div>
            <p className="admin-eyebrow">FROZEN FOOD ORDER</p>
            <h1>Dashboard Admin</h1>
            <p className="admin-subtitle">
              Kelola produk, pesanan, dan administrasi toko.
            </p>
          </div>

          <button className="admin-back-button" onClick={onBack}>
            ← Kembali ke Toko
          </button>
        </header>

        <nav className="admin-tabs">
          <button
            className={activeTab === 'tambah' ? 'admin-tab active' : 'admin-tab'}
            onClick={() => changeTab('tambah')}
          >
            + Tambah Produk
          </button>

          <button
            className={activeTab === 'edit' ? 'admin-tab active' : 'admin-tab'}
            onClick={() => changeTab('edit')}
          >
            Edit Produk
          </button>

          <button
            className={activeTab === 'laporan' ? 'admin-tab active' : 'admin-tab'}
            onClick={() => changeTab('laporan')}
          >
            Laporan Administrasi
          </button>
        </nav>

        <div className="admin-tab-content">
          {activeTab === 'tambah' && renderProductForm()}

          {activeTab === 'edit' && (
            <>
              {editId !== null && renderProductForm()}
              {renderProductList()}
            </>
          )}

          {activeTab === 'laporan' && <AdminOrders />}
        </div>

      </div>
    </main>
  )
}

export default Admin
