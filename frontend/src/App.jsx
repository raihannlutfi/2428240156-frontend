import { useEffect, useMemo, useState } from 'react'
import './App.css'

const TOKEN_KEY = 'parkir-token'
const PAGE_SIZE = 10

async function request(path, { method = 'GET', token, body } = {}) {
  let response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
  } catch {
    throw new Error('Tidak dapat terhubung ke server. Pastikan backend sedang berjalan.')
  }

  if (!response.ok) {
    const text = await response.text()
    let message = `Permintaan gagal (HTTP ${response.status})`
    if (text) {
      try {
        message = JSON.parse(text).message || message
      } catch {
        message = text
      }
    }
    const error = new Error(message)
    error.status = response.status
    throw error
  }

  if (response.status === 204) return null
  return response.json()
}

function formatDate(value) {
  if (!value) return '-'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleString('id-ID')
}

function formatCurrency(value) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value || 0)
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '')
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)))
  const [authNotice, setAuthNotice] = useState('')
  const [activePage, setActivePage] = useState('dashboard')
  const [records, setRecords] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [savedVehicles, setSavedVehicles] = useState([])
  const [users, setUsers] = useState([])
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalBiaya, setTotalBiaya] = useState(0)
  const [activeCount, setActiveCount] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [dialog, setDialog] = useState('')
  const [selectedUser, setSelectedUser] = useState(null)
  const [busyRecord, setBusyRecord] = useState('')
  const [busyPlate, setBusyPlate] = useState('')

  useEffect(() => {
    if (!token) return undefined

    let cancelled = false
    request('/auth/me', { token })
      .then((profile) => {
        if (!cancelled) {
          setUser(profile)
          setAuthNotice('')
        }
      })
      .catch((requestError) => {
        if (cancelled) return
        setUser(null)
        setAuthNotice(requestError.message)
        if (requestError.status === 401) {
          localStorage.removeItem(TOKEN_KEY)
          setAuthLoading(false)
          setToken('')
          setActivePage('dashboard')
        }
      })
      .finally(() => {
        if (!cancelled) setAuthLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [token])

  useEffect(() => {
    let cancelled = false
    const userRequest = activePage === 'users' && user?.role === 'admin'
      ? request('/users', { token })
      : Promise.resolve([])
    const savedVehiclesRequest = activePage === 'parking' && token
      ? request('/parking-records/my-vehicles', { token })
      : Promise.resolve([])
    Promise.all([
      request(`/parking-records?page=${page}&limit=${PAGE_SIZE}`),
      request('/kendaraan'),
      userRequest,
      savedVehiclesRequest,
    ])
      .then(([parkingResult, vehicleResult, userResult, savedVehicleResult]) => {
        if (cancelled) return
        setRecords(parkingResult.data)
        setTotal(parkingResult.total)
        setTotalBiaya(parkingResult.totalBiaya)
        setActiveCount(parkingResult.activeCount)
        setTotalPages(Math.max(parkingResult.totalPages, 1))
        setVehicles(vehicleResult)
        setUsers(userResult)
        setSavedVehicles(savedVehicleResult)
        setError('')
      })
      .catch((requestError) => {
        if (!cancelled) setError(requestError.message)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [activePage, page, reloadKey, token, user?.role])

  function loadData() {
    setLoading(true)
    setReloadKey((value) => value + 1)
  }

  const filteredRecords = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()
    return records.filter((record) => {
      const isActive = !record.waktuKeluar
      const matchesStatus = statusFilter === 'all'
        || (statusFilter === 'active' && isActive)
        || (statusFilter === 'closed' && !isActive)
      const matchesSearch = !normalizedSearch
        || [record.platNomor, record.kendaraan?.jenisKendaraan, record.kendaraanId?.jenisKendaraan]
          .some((value) => String(value || '').toLowerCase().includes(normalizedSearch))
      return matchesStatus && matchesSearch
    })
  }, [records, search, statusFilter])

  async function handleLogin(credentials) {
    const result = await request('/auth/login', {
      method: 'POST',
      body: credentials,
    })
    const profile = await request('/auth/me', { token: result.token })
    localStorage.setItem(TOKEN_KEY, result.token)
    setToken(result.token)
    setUser(profile)
    setAuthNotice('')
    setDialog('')
  }

  async function handleRegister(credentials) {
    await request('/auth/register', {
      method: 'POST',
      body: credentials,
    })
  }

  function handleLogout() {
    localStorage.removeItem(TOKEN_KEY)
    setToken('')
    setUser(null)
    setAuthLoading(false)
    setAuthNotice('')
    setActivePage('dashboard')
  }

  async function handleCreateParking({ platNomor, jenisKendaraan }) {
    const result = await request('/parking-records', {
      method: 'POST',
      token,
      body: {
        platNomor: platNomor.trim().toUpperCase(),
        jenisKendaraan: jenisKendaraan.trim(),
      },
    })
    setDialog('')
    setPage(1)
    setLoading(true)
    setSuccessMessage(result.alreadyActive
      ? `Plat ${platNomor.trim().toUpperCase()} sudah tercatat sedang parkir.`
      : `Kendaraan ${platNomor.trim().toUpperCase()} berhasil dicatat masuk.`)
    setReloadKey((value) => value + 1)
  }

  async function handleQuickEntry(vehicle) {
    setBusyPlate(vehicle.platNomor)
    setError('')
    setSuccessMessage('')
    try {
      await handleCreateParking({
        platNomor: vehicle.platNomor,
        jenisKendaraan: vehicle.jenisKendaraan,
      })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyPlate('')
    }
  }

  async function handleCloseParking(record) {
    if (!token) {
      setDialog('account')
      return
    }

    setBusyRecord(record._id)
    setError('')
    try {
      await request(`/parking-records/${record._id}`, {
        method: 'PUT',
        token,
      })
      setLoading(true)
      setSuccessMessage(`Kendaraan ${record.platNomor} berhasil dicatat keluar.`)
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusyRecord('')
    }
  }

  async function handleCreateVehicle(vehicle) {
    await request('/kendaraan', { method: 'POST', token, body: vehicle })
    setDialog('')
    setLoading(true)
    setSuccessMessage('Jenis kendaraan berhasil ditambahkan.')
    setReloadKey((value) => value + 1)
  }

  async function handleDeleteVehicle(vehicle) {
    if (!window.confirm(`Hapus jenis kendaraan "${vehicle.jenisKendaraan}"?`)) return

    setError('')
    try {
      await request(`/kendaraan/${vehicle._id}`, { method: 'DELETE', token })
      setLoading(true)
      setSuccessMessage('Jenis kendaraan berhasil dihapus.')
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  async function handleResetPassword(userId, password) {
    await request(`/users/${userId}/password`, {
      method: 'PATCH',
      token,
      body: { password },
    })
    setLoading(true)
    setReloadKey((value) => value + 1)
  }

  async function handleDeleteRecord(record) {
    if (!window.confirm(`Hapus catatan parkir ${record.platNomor || ''}?`)) return

    setError('')
    try {
      await request(`/parking-records/${record._id}`, { method: 'DELETE', token })
      setLoading(true)
      setReloadKey((value) => value + 1)
    } catch (requestError) {
      setError(requestError.message)
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(event) => event.preventDefault()}>
          <span className="brand-mark">P</span>
          <span>Parkir<span className="brand-light">Ku</span></span>
        </a>
        <p className="sidebar-caption">MANAJEMEN PARKIR</p>
        <nav className="side-nav" aria-label="Navigasi utama">
          <button
            className={activePage === 'dashboard' ? 'nav-item active' : 'nav-item'}
            onClick={() => {
              setLoading(true)
              setActivePage('dashboard')
            }}
          >
            <span className="nav-icon">01</span>Dashboard
          </button>
          <button
            className={activePage === 'vehicles' ? 'nav-item active' : 'nav-item'}
            onClick={() => {
              setLoading(true)
              setActivePage('vehicles')
            }}
          >
            <span className="nav-icon">02</span>Kendaraan
          </button>
          <button
            className={activePage === 'parking' ? 'nav-item active' : 'nav-item'}
            onClick={() => {
              setLoading(true)
              setActivePage('parking')
            }}
          >
            <span className="nav-icon">03</span>Catat Parkir
          </button>
          {user?.role === 'admin' && (
            <button
              className={activePage === 'users' ? 'nav-item active' : 'nav-item'}
              onClick={() => {
                setLoading(true)
                setActivePage('users')
              }}
            >
              <span className="nav-icon">04</span>Pengguna
            </button>
          )}
        </nav>
        <div className="sidebar-bottom">
          <span className="status-dot" />
          <span>Panel parkir</span>
          <span className="version">v1.0</span>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">
            ParkirKu <span>/</span> {
              activePage === 'dashboard' ? 'Dashboard'
                : activePage === 'vehicles' ? 'Kendaraan'
                  : activePage === 'parking' ? 'Catat Parkir' : 'Pengguna'
            }
          </div>
          <div className="account-area">
            {authLoading ? (
              <span className="account-muted">Memeriksa sesi...</span>
            ) : user ? (
              <>
                <span className="account-avatar">{user.username?.[0]?.toUpperCase() || 'U'}</span>
                <span className="account-name">{user.username}</span>
                <button className="button button-quiet button-small" onClick={handleLogout}>Keluar</button>
              </>
            ) : (
              <button className="button button-secondary button-small" onClick={() => setDialog('account')}>Masuk</button>
            )}
          </div>
        </header>

        <div className="page-content">
          {authNotice && !user && <div className="notice">{authNotice}</div>}
          {error && <div className="error-banner" role="alert">{error}</div>}
          {successMessage && <div className="success-banner" role="status">{successMessage}</div>}

          {activePage === 'dashboard' ? (
            <>
              <section className="page-heading">
                <div>
                  <p className="eyebrow">RINGKASAN HARI INI</p>
                  <h1>Dashboard</h1>
                  <p className="page-description">Pantau kendaraan masuk dan aktivitas area parkir.</p>
                </div>
                <button
                  className="button button-primary"
                  onClick={() => {
                    if (!user) setDialog('account')
                    else {
                      setLoading(true)
                      setActivePage('parking')
                    }
                  }}
                >
                  <span className="button-plus">+</span> Catat kendaraan
                </button>
              </section>

              <section className="stats-grid" aria-label="Ringkasan parkir">
                <StatCard label="Total catatan" value={total} detail="Seluruh riwayat parkir" tone="blue" />
                <StatCard label="Sedang parkir" value={activeCount} detail="Seluruh kendaraan" tone="green" />
                <StatCard label="Jenis kendaraan" value={vehicles.length} detail="Terdaftar di sistem" tone="violet" />
                <StatCard label="Total biaya parkir" value={formatCurrency(totalBiaya)} detail="Rp5.000 per jam penuh" tone="blue" />
              </section>

              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Aktivitas parkir</h2>
                    <p>Tarif Rp5.000 per jam penuh; biaya dihitung saat kendaraan keluar.</p>
                  </div>
                  <button className="button button-secondary button-small" onClick={loadData} disabled={loading}>
                    Muat ulang
                  </button>
                </div>
                <div className="table-tools">
                  <label className="search-box">
                    <span aria-hidden="true">⌕</span>
                    <input
                      type="search"
                      placeholder="Cari plat atau jenis kendaraan"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </label>
                  <select
                    className="filter-select"
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                    aria-label="Filter status"
                  >
                    <option value="all">Semua status</option>
                    <option value="active">Sedang parkir</option>
                    <option value="closed">Sudah keluar</option>
                  </select>
                </div>
                <ParkingTable
                  records={filteredRecords}
                  loading={loading}
                  isAdmin={user?.role === 'admin'}
                  currentUserId={user?.id}
                  busyRecord={busyRecord}
                  onClose={handleCloseParking}
                  onDelete={handleDeleteRecord}
                />
                <div className="pagination">
                  <span>{total ? `Halaman ${page} dari ${totalPages} - ${total} catatan` : 'Belum ada catatan parkir'}</span>
                  <div>
                    <button
                      className="button button-secondary button-small"
                      onClick={() => {
                        setLoading(true)
                        setPage((value) => Math.max(1, value - 1))
                      }}
                      disabled={page <= 1 || loading}
                    >
                      Sebelumnya
                    </button>
                    <button
                      className="button button-secondary button-small"
                      onClick={() => {
                        setLoading(true)
                        setPage((value) => Math.min(totalPages, value + 1))
                      }}
                      disabled={page >= totalPages || loading}
                    >
                      Berikutnya
                    </button>
                  </div>
                </div>
              </section>
            </>
          ) : activePage === 'vehicles' ? (
            <section className="vehicle-page">
              <div className="page-heading">
                <div>
                  <p className="eyebrow">DATA MASTER</p>
                  <h1>Kendaraan</h1>
                  <p className="page-description">Daftar jenis kendaraan yang tersedia untuk dicatat.</p>
                </div>
                {user?.role === 'admin' && (
                  <button className="button button-primary" onClick={() => setDialog('vehicle')}>
                    <span className="button-plus">+</span> Tambah kendaraan
                  </button>
                )}
              </div>
              {user && user.role !== 'admin' && (
                <div className="notice">Masuk sebagai admin untuk menambahkan kendaraan.</div>
              )}
              <section className="panel">
                <div className="panel-heading">
                  <div>
                    <h2>Jenis kendaraan terdaftar</h2>
                    <p>{vehicles.length} jenis kendaraan</p>
                  </div>
                  <button className="button button-secondary button-small" onClick={loadData} disabled={loading}>
                    Muat ulang
                  </button>
                </div>
                <VehicleTable
                  vehicles={vehicles}
                  loading={loading}
                  canDelete={user?.role === 'admin'}
                  onDelete={handleDeleteVehicle}
                />
              </section>
            </section>
          ) : activePage === 'parking' ? (
            <ParkingPage
              user={user}
              savedVehicles={savedVehicles}
              loading={loading}
              busyPlate={busyPlate}
              onLogin={() => setDialog('account')}
              onRegisterVehicle={() => setDialog('parking')}
              onQuickEntry={handleQuickEntry}
            />
          ) : user?.role === 'admin' ? (
            <UsersPage
              users={users}
              loading={loading}
              currentUserId={user.id}
              onReset={(targetUser) => {
                setSelectedUser(targetUser)
                setDialog('reset-password')
              }}
              onReload={loadData}
            />
          ) : null}
        </div>
      </main>

      {dialog === 'account' && (
        <AccountDialog
          onClose={() => setDialog('')}
          onLogin={handleLogin}
          onRegister={handleRegister}
        />
      )}
      {dialog === 'parking' && (
        <ParkingDialog
          onClose={() => setDialog('')}
          onSubmit={handleCreateParking}
        />
      )}
      {dialog === 'vehicle' && user?.role === 'admin' && (
        <VehicleDialog onClose={() => setDialog('')} onSubmit={handleCreateVehicle} />
      )}
      {dialog === 'reset-password' && selectedUser && user?.role === 'admin' && (
        <ResetPasswordDialog
          user={selectedUser}
          onClose={() => {
            setDialog('')
            setSelectedUser(null)
          }}
          onSubmit={handleResetPassword}
        />
      )}
    </div>
  )
}

function StatCard({ label, value, detail, tone }) {
  return (
    <article className="stat-card">
      <span className={`stat-icon ${tone}`} aria-hidden="true">{label[0]}</span>
      <div>
        <p className="stat-label">{label}</p>
        <p className="stat-value">{value}</p>
        <p className="stat-detail">{detail}</p>
      </div>
    </article>
  )
}

function ParkingTable({ records, loading, isAdmin, currentUserId, busyRecord, onClose, onDelete }) {
  if (loading) return <div className="empty-state">Memuat catatan parkir...</div>
  if (!records.length) return <div className="empty-state">Tidak ada catatan yang cocok.</div>

  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th>Plat nomor</th>
            <th>Kendaraan</th>
            <th>Waktu masuk</th>
            <th>Waktu keluar</th>
            <th>Biaya</th>
            <th>Status</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          {records.map((record) => {
            const active = !record.waktuKeluar
            const canClose = isAdmin || String(record.userId || '') === currentUserId
            const vehicleName = record.kendaraan?.jenisKendaraan
              || record.kendaraanId?.jenisKendaraan
              || '-'
            return (
              <tr key={record._id}>
                <td><span className="plate-number">{record.platNomor || '-'}</span></td>
                <td>{vehicleName}</td>
                <td>{formatDate(record.waktuMasuk)}</td>
                <td>{formatDate(record.waktuKeluar)}</td>
                <td>{record.waktuKeluar ? formatCurrency(record.biaya) : 'Belum keluar'}</td>
                <td>
                  <span className={active ? 'badge badge-active' : 'badge badge-complete'}>
                    <span />{active ? 'Parkir' : 'Selesai'}
                  </span>
                </td>
                <td>
                  <div className="row-actions">
                    {active && canClose && (
                      <button
                        className="text-button"
                        onClick={() => onClose(record)}
                        disabled={busyRecord === record._id}
                      >
                        {busyRecord === record._id ? 'Menyimpan...' : 'Keluar'}
                      </button>
                    )}
                    {isAdmin && (
                      <button className="text-button danger" onClick={() => onDelete(record)}>Hapus</button>
                    )}
                    {!active && !isAdmin && <span className="muted">-</span>}
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function VehicleTable({ vehicles, loading, canDelete, onDelete }) {
  if (loading) return <div className="empty-state">Memuat kendaraan...</div>
  if (!vehicles.length) return <div className="empty-state">Belum ada jenis kendaraan terdaftar.</div>

  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            <th>Jenis kendaraan</th>
            {canDelete && <th>Aksi</th>}
          </tr>
        </thead>
        <tbody>
          {vehicles.map((vehicle) => (
            <tr key={vehicle._id}>
              <td><span className="plate-number">{vehicle.jenisKendaraan}</span></td>
              {canDelete && (
                <td>
                  <button className="text-button danger" onClick={() => onDelete(vehicle)}>
                    Hapus
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function ParkingPage({
  user,
  savedVehicles,
  loading,
  busyPlate,
  onLogin,
  onRegisterVehicle,
  onQuickEntry,
}) {
  const isLoggedIn = Boolean(user)

  return (
    <section className="vehicle-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">MASUK CEPAT</p>
          <h1>Catat Parkir</h1>
          <p className="page-description">
            Daftarkan plat dan jenis kendaraan sekali. Kunjungan berikutnya cukup tekan Masuk.
          </p>
        </div>
        {isLoggedIn && (
          <button
            className="button button-primary"
            onClick={onRegisterVehicle}
          >
            <span className="button-plus">+</span> Daftarkan kendaraan
          </button>
        )}
      </div>

      {!isLoggedIn ? (
        <div className="notice">
          Masuk untuk mendaftarkan kendaraan dan menggunakan fitur Masuk cepat.
          <button className="inline-link notice-link" onClick={onLogin}>Masuk</button>
        </div>
      ) : null}

      {isLoggedIn && (
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Kendaraan saya</h2>
              <p>Pilih Masuk saat plat datang. Plat yang sedang parkir tidak dapat dimasukkan dua kali.</p>
            </div>
          </div>
          {loading ? (
            <div className="empty-state">Memuat kendaraan tersimpan...</div>
          ) : !savedVehicles.length ? (
            <div className="empty-state">
              Belum ada plat tersimpan. Daftarkan plat dan jenis kendaraan untuk kunjungan pertama.
            </div>
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr><th>Plat nomor</th><th>Jenis kendaraan</th><th>Status</th><th>Aksi</th></tr>
                </thead>
                <tbody>
                  {savedVehicles.map((vehicle) => {
                    const active = Boolean(vehicle.activeRecord)
                    return (
                      <tr key={vehicle.platNomor}>
                        <td><span className="plate-number">{vehicle.platNomor}</span></td>
                        <td>{vehicle.jenisKendaraan || '-'}</td>
                        <td>
                          <span className={active ? 'badge badge-active' : 'badge badge-complete'}>
                            <span />{active ? 'Sedang parkir' : 'Di luar'}
                          </span>
                        </td>
                        <td>
                          <button
                            className={active ? 'button button-secondary button-small' : 'button button-primary button-small'}
                            onClick={() => onQuickEntry(vehicle)}
                            disabled={active || busyPlate === vehicle.platNomor}
                          >
                            {active ? 'Sudah masuk' : busyPlate === vehicle.platNomor ? 'Memproses...' : 'Masuk'}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </section>
  )
}

function UsersPage({ users, loading, currentUserId, onReset, onReload }) {
  return (
    <section className="vehicle-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">AKSES SISTEM</p>
          <h1>Pengguna</h1>
          <p className="page-description">Kelola akun dan bantu pengguna yang lupa password.</p>
        </div>
        <button className="button button-secondary" onClick={onReload} disabled={loading}>
          Muat ulang
        </button>
      </div>
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Daftar pengguna</h2>
            <p>{users.length} akun terdaftar</p>
          </div>
        </div>
        {loading ? (
          <div className="empty-state">Memuat pengguna...</div>
        ) : !users.length ? (
          <div className="empty-state">Belum ada pengguna terdaftar.</div>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr><th>Username</th><th>Peran</th><th>Aksi</th></tr>
              </thead>
              <tbody>
                {users.map((listedUser) => (
                  <tr key={listedUser._id}>
                    <td><span className="plate-number">{listedUser.username}</span></td>
                    <td><span className="role-badge">{listedUser.role}</span></td>
                    <td>
                      {listedUser._id === currentUserId ? (
                        <span className="muted">Akun Anda</span>
                      ) : (
                        <button className="text-button" onClick={() => onReset(listedUser)}>
                          Atur ulang password
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  )
}

function Modal({ title, onClose, children }) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-heading">
          <h2 id="modal-title">{title}</h2>
          <button className="modal-close" onClick={onClose} aria-label="Tutup">x</button>
        </div>
        {children}
      </section>
    </div>
  )
}

function AccountDialog({ onClose, onLogin, onRegister }) {
  const [mode, setMode] = useState('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [showResetHelp, setShowResetHelp] = useState(false)
  const [saving, setSaving] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      if (mode === 'register') {
        if (password !== confirmPassword) {
          throw new Error('Konfirmasi password tidak sama.')
        }
        await onRegister({ username, password })
        setMode('login')
        setPassword('')
        setConfirmPassword('')
        setSuccess('Akun berhasil dibuat. Silakan masuk dengan akun baru.')
      } else {
        await onLogin({ username, password })
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  function switchMode(nextMode) {
    setMode(nextMode)
    setError('')
    setSuccess('')
    setShowResetHelp(false)
  }

  return (
    <Modal title={mode === 'login' ? 'Masuk ke ParkirKu' : 'Buat akun ParkirKu'} onClose={onClose}>
      <form className="form-stack" onSubmit={submit}>
        <p className="modal-description">
          {mode === 'login'
            ? 'Gunakan akun yang terdaftar di sistem parkir.'
            : 'Buat akun baru untuk mencatat aktivitas parkir.'}
        </p>
        <label>Username
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            minLength={3}
            required
          />
        </label>
        <label>Password
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            minLength={8}
            maxLength={72}
            required
          />
        </label>
        {mode === 'register' && (
          <label>Konfirmasi password
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
            />
          </label>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        {success && <p className="form-success" role="status">{success}</p>}
        {mode === 'login' && (
          <div className="account-help">
            <button
              type="button"
              className="inline-link"
              onClick={() => setShowResetHelp((value) => !value)}
            >
              Lupa password?
            </button>
            {showResetHelp && (
              <p>
                Hubungi admin untuk mengatur ulang password. Admin dapat mengaturnya dari menu Pengguna.
              </p>
            )}
          </div>
        )}
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>Batal</button>
          <button className="button button-primary" disabled={saving}>
            {saving ? 'Memproses...' : mode === 'login' ? 'Masuk' : 'Buat akun'}
          </button>
        </div>
        <p className="account-switch">
          {mode === 'login' ? 'Belum punya akun?' : 'Sudah punya akun?'}{' '}
          <button
            type="button"
            className="inline-link"
            onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
          >
            {mode === 'login' ? 'Buat akun' : 'Masuk'}
          </button>
        </p>
      </form>
    </Modal>
  )
}

function ResetPasswordDialog({ user, onClose, onSubmit }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [completed, setCompleted] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSubmit(user._id, password)
      setCompleted(true)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title={`Atur ulang password: ${user.username}`} onClose={onClose}>
      {completed ? (
        <div className="form-stack">
          <p className="form-success" role="status">Password berhasil diatur ulang.</p>
          <p className="modal-description">
            Sampaikan password baru kepada pengguna melalui saluran pribadi dan aman.
          </p>
          <label>Password baru
            <input value={password} readOnly onFocus={(event) => event.target.select()} />
          </label>
          <div className="form-actions">
            <button className="button button-primary" onClick={onClose}>Selesai</button>
          </div>
        </div>
      ) : (
        <form className="form-stack" onSubmit={submit}>
          <p className="modal-description">
            Masukkan password baru untuk akun ini. Password minimal 8 karakter.
          </p>
          <label>Password baru
            <input
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={8}
              maxLength={72}
              autoComplete="new-password"
              required
            />
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="form-actions">
            <button type="button" className="button button-secondary" onClick={onClose}>Batal</button>
            <button className="button button-primary" disabled={saving}>
              {saving ? 'Menyimpan...' : 'Atur ulang password'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  )
}

function ParkingDialog({ onClose, onSubmit }) {
  const [platNomor, setPlatNomor] = useState('')
  const [jenisKendaraan, setJenisKendaraan] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSubmit({ platNomor, jenisKendaraan })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Daftarkan kendaraan" onClose={onClose}>
      <form className="form-stack" onSubmit={submit}>
        <p className="modal-description">
          Masukkan plat dan jenis kendaraan sekali. Jenis yang belum terdaftar akan ditambahkan otomatis.
          Kunjungan berikutnya cukup tekan Masuk dari daftar kendaraan saya.
        </p>
        <label>Plat nomor
          <input
            value={platNomor}
            onChange={(event) => setPlatNomor(event.target.value)}
            placeholder="Contoh: BG 1234 AB"
            autoFocus
            required
          />
        </label>
        <label>Jenis kendaraan
          <input
            value={jenisKendaraan}
            onChange={(event) => setJenisKendaraan(event.target.value)}
            placeholder="Contoh: Mobil atau Sepeda Motor"
            maxLength={50}
            required
          />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>Batal</button>
          <button className="button button-primary" disabled={saving}>
            {saving ? 'Menyimpan...' : 'Daftarkan dan masuk'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function VehicleDialog({ onClose, onSubmit }) {
  const [jenisKendaraan, setJenisKendaraan] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onSubmit({ jenisKendaraan })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Tambah jenis kendaraan" onClose={onClose}>
      <form className="form-stack" onSubmit={submit}>
        <p className="modal-description">Masukkan satu jenis kendaraan, misalnya Mobil atau Sepeda Motor.</p>
        <label>Jenis kendaraan
          <input value={jenisKendaraan} onChange={(event) => setJenisKendaraan(event.target.value)} required />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="form-actions">
          <button type="button" className="button button-secondary" onClick={onClose}>Batal</button>
          <button className="button button-primary" disabled={saving}>{saving ? 'Menyimpan...' : 'Tambah kendaraan'}</button>
        </div>
      </form>
    </Modal>
  )
}

export default App
