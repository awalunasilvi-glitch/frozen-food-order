
import React, { useEffect, useState } from 'react'
import { supabase } from './supabase'
import './Admin.css'
import AdminOrders from './AdminOrders'

function Admin({ onBack }) {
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

  function resetForm() {
    setForm({
      name: '',
      description: '',
      price: '',
      stock: '',
      image_url: ''
    })
    setEditId(null)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)

    const productData = {
      name: form.name.trim(),
      description: form.description.trim(),
      price: Number(form.price),
      stock: Number(form.stock),
      image_url: form.image_url.trim() || null
    }

    let result

    if (editId) {
      result = await supabase
        .from('products')
        .update(productData)
        .eq('id', editId)
    } else {
      result = await supabase
        .from('products')
        .insert([productData])
    }

    if (result.error) {
      alert('Gagal menyimpan produk: ' + result.error.message)
    } else {
      alert(editId ? 'Produk berhasil diperbarui!' : 'Produk berhasil ditambahkan!')
      resetForm()
      await fetchProducts()
    }

    setSaving(false)
  }

  function handleEdit(product) {
    setEditId(product.id)

    setForm({
      name: product.name || '',
      description: product.description || '',
      price: String(product.price ?? ''),
      stock: String(product.stock ?? ''),
      image_url: product.image_url || ''
    })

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

  return (
    <main className="admin-page">
      <div className="admin-container">

        <header className="admin-header">
          <div>
            <p className="admin-eyebrow">FROZEN FOOD ORDER</p>
            <h1>Dashboard Admin</h1>
            <p className="admin-subtitle">
              Kelola produk dan persediaan toko dengan mudah.
            </p>
          </div>

          <button className="admin-back-button" onClick={onBack}>
            ← Kembali ke Toko
          </button>
        </header>

        <section className="admin-form-card">
          <div className="admin-section-heading">
            <div>
              <h2>{editId ? 'Edit Produk' : 'Tambah Produk'}</h2>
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
                  placeholder="Contoh: 20"
                  required
                />
              </div>
            </div>

            <div className="admin-field">
              <label htmlFor="product-image">Lokasi Foto Produk</label>
              <input
                id="product-image"
                name="image_url"
                value={form.image_url}
                onChange={handleChange}
                placeholder="/images/nama-foto.jpg"
              />
              <small>
                Contoh: /images/tahu-bakso.jpg
              </small>
            </div>

            <div className="admin-form-actions">
              <button
                className="admin-primary-button"
                type="submit"
                disabled={saving}
              >
                {saving
                  ? 'Menyimpan...'
                  : editId
                    ? 'Simpan Perubahan'
                    : '+ Tambah Produk'}
              </button>

              {editId && (
                <button
                  className="admin-cancel-button"
                  type="button"
                  onClick={resetForm}
                >
                  Batal Edit
                </button>
              )}
            </div>
          </form>
        </section>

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

        <AdminOrders />

      </div>
    </main>
  )
}

export default Admin