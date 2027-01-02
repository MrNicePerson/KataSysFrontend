import Swal from 'sweetalert2'
import ErrorBoundary from './src/components/ErrorBoundary.jsx'
import SyncStatus from './src/components/SyncStatus.jsx'
import { saveWithLocalSync, readPendingQueue } from './src/api/pendingSync.js'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { apiRequest, changePassword, getBootstrapStatus, getCurrentUser, getSaleDayStatus as fetchSaleDayStatus, getWorkspace, registerAccount, signIn } from './src/api/client.js'
import AccountStatement from './src/components/AccountStatement/AccountStatement.jsx'
import Header from './src/components/Header/Header.jsx'
import NotificationsPage from './src/components/Notifications/Notifications.jsx'
import Footer from './src/components/Footer/Footer.jsx'
import Sidebar from './src/components/Sidebar/Sidebar.jsx'
import SignIn from './src/components/SignIn/SignIn.jsx'
import { createEmptyDatabase } from './src/data/businessLogic.js'
import { receiptBill } from './src/data/receiptBill.js'
import { getSaleDayStatus } from './src/data/saleDayStatus.js'
import { billBackdate, shiftDate } from './src/data/billBackdate.js'
import SaleAccessGate from './src/components/SaleAccessGate/SaleAccessGate.jsx'
import { useDocumentLanguage } from './src/i18n/urdu.js'
import { createTripleRightShortcut, navigationReturnTarget } from './src/keyboard/sidebarNavigation.js'
import { runSingleFlight } from './src/keyboard/singleFlight.js'
import { hasModulePermission, hasModuleView } from './src/permissions.js'

const CHUNK_RELOAD_KEY = 'kata:chunk-reload-attempt'
function lazyWithReload(factory) {
  return lazy(() =>
    factory().catch((err) => {
      const message = String(err?.message || err || '')
      const isChunkError =
        err?.name === 'ChunkLoadError' ||
        /Failed to fetch dynamically imported module/i.test(message) ||
        /Importing a module script failed/i.test(message) ||
        /error loading dynamically imported module/i.test(message)
      if (isChunkError && typeof window !== 'undefined') {
        try {
          const last = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0)
          if (Date.now() - last > 10000) {
            sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()))
            window.location.reload()
            return { default: () => null }
          }
        } catch {}
      }
      throw err
    })
  )
}

const NewSale = lazyWithReload(() => import('./src/pages/new-sale/NewSale.jsx'))
const NewCustomer = lazyWithReload(() => import('./src/pages/new-customer/NewCustomer.jsx'))
const BillsReceipts = lazyWithReload(() => import('./src/pages/bills-receipts/BillsReceipts.jsx'))
const BillReceipt = lazyWithReload(() => import('./src/pages/bill-receipt/BillReceipt.jsx'))
const CustomerReturns = lazyWithReload(() => import('./src/pages/customer-returns/CustomerReturns.jsx'))
const OrdersHeld = lazyWithReload(() => import('./src/pages/orders-held/OrdersHeld.jsx'))
const StockProducts = lazyWithReload(() => import('./src/pages/stock-products/StockProducts.jsx'))
const ReceiveStock = lazyWithReload(() => import('./src/pages/receive-stock/ReceiveStock.jsx'))
const Suppliers = lazyWithReload(() => import('./src/pages/suppliers/Suppliers.jsx'))
const CustomerKhata = lazyWithReload(() => import('./src/pages/customer-khata/CustomerKhata.jsx'))
const ChequeRegister = lazyWithReload(() => import('./src/pages/cheque-register/ChequeRegister.jsx'))
const ShopExpenses = lazyWithReload(() => import('./src/pages/shop-expenses/ShopExpenses.jsx'))
const DailyClosing = lazyWithReload(() => import('./src/pages/daily-closing/DailyClosing.jsx'))
const Reports = lazyWithReload(() => import('./src/pages/reports/Reports.jsx'))
const Settings = lazyWithReload(() => import('./src/pages/settings/Settings.jsx'))
const Claims = lazyWithReload(() => import('./src/pages/claims/Claims.jsx'))
const SupplierReturns = lazyWithReload(() => import('./src/pages/supplier-returns/SupplierReturns.jsx'))
const PurchaseOrders = lazyWithReload(() => import('./src/pages/purchase-orders/PurchaseOrders.jsx'))

const pagePermissions = {
  'new-sale': 'sales',
  bills: 'sales',
  'bill-receipt': 'sales',
  'new-customer': 'customers',
  returns: 'returns',
  orders: 'orders',
  stock: 'stock',
  receive: 'purchases',
  'supplier-returns': 'stock',
  claims: 'stock',
  suppliers: 'suppliers',
  khata: 'customers',
  cheques: 'cheques',
  expenses: 'finance',
  closing: 'dailyClosing',
  reports: 'reports',
  settings: 'settings',
}

const pageOrder = Object.entries(pagePermissions)
  .filter(([page]) => !['bill-receipt', 'new-customer'].includes(page))
  .map(([page]) => page)

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('katasys-token') || '')
  const [user, setUser] = useState(null)
  const [syncEnabled, setSyncEnabled] = useState(false)
  const [workspaceRevision, setWorkspaceRevision] = useState(0)
  const [syncRevision, setSyncRevision] = useState(0)
  const [database, setDatabase] = useState(createEmptyDatabase)
  const [authLoading, setAuthLoading] = useState(() => Boolean(sessionStorage.getItem('katasys-token')))
  const [registrationAvailable, setRegistrationAvailable] = useState(false)
  const [language, setLanguage] = useState(() => localStorage.getItem('katasys-language') === 'ur' ? 'ur' : 'en')
  const [operationError, setOperationError] = useState('')
  const [isSidebarOpen, setSidebarOpen] = useState(false)
  const [currentPage, setCurrentPage] = useState('new-sale')
  const [selectedCustomerId, setSelectedCustomerId] = useState('walk-in')
  const [customerKhataTab, setCustomerKhataTab] = useState('accounts')
  const [customerReturnPage, setCustomerReturnPage] = useState('new-sale')
  const [currentReceipt, setCurrentReceipt] = useState(null)
  const [receiptReturnPage, setReceiptReturnPage] = useState('new-sale')
  const [currentStatement, setCurrentStatement] = useState(null)
  const [resumeDraft, setResumeDraft] = useState(null)
  const [editingBillId, setEditingBillId] = useState(null)
  const [saleTabs, setSaleTabs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('katasys-sale-tabs'))
      if (Array.isArray(saved) && saved.length) return saved
    } catch {}
    return [{ id: 'tab-1', label: 'Bill 1', hasContent: false }]
  })
  const [activeTabId, setActiveTabId] = useState(() => {
    try { return localStorage.getItem('katasys-active-tab') || 'tab-1' } catch { return 'tab-1' }
  })
  const [serverSaleDayStatus, setServerSaleDayStatus] = useState(null)
  // Kept as long as the sign-in, so a reload cannot put a half-entered old bill back on today.
  const [chosenBillDate, setChosenBillDate] = useState(() => sessionStorage.getItem('katasys-bill-date') || '')
  const [dailyClosingInitialTab, setDailyClosingInitialTab] = useState('overview')
  const [openingRedirectToSale, setOpeningRedirectToSale] = useState(false)
  const menuButtonRef = useRef(null)
  const navigationOpenerRef = useRef(null)
  const pendingMutationRef = useRef(new Set())
  const tabCounterRef = useRef(saleTabs.reduce((max, t) => Math.max(max, parseInt(t.id.replace('tab-', '')) || 0), 0))

  useEffect(() => {
    try { localStorage.setItem('katasys-sale-tabs', JSON.stringify(saleTabs)) } catch {}
  }, [saleTabs])
  useEffect(() => {
    try { localStorage.setItem('katasys-active-tab', activeTabId) } catch {}
  }, [activeTabId])

  const addSaleTab = () => {
    tabCounterRef.current += 1
    const id = `tab-${tabCounterRef.current}`
    setSaleTabs(prev => [...prev, { id, label: `Bill ${tabCounterRef.current}`, hasContent: false }])
    setActiveTabId(id)
    setSelectedCustomerId('walk-in')
    setResumeDraft(null)
    setEditingBillId(null)
  }
  const closeSaleTab = (tabId) => {
    try { localStorage.removeItem(`katasys-draft-${tabId}`) } catch {}
    setSaleTabs(prev => {
      const next = prev.filter(t => t.id !== tabId)
      if (!next.length) {
        tabCounterRef.current += 1
        const id = `tab-${tabCounterRef.current}`
        next.push({ id, label: `Bill ${tabCounterRef.current}`, hasContent: false })
      }
      if (activeTabId === tabId) setActiveTabId(next[Math.max(0, prev.findIndex(t => t.id === tabId) - 1)]?.id || next[0].id)
      return next
    })
    setResumeDraft(null)
    setEditingBillId(null)
  }
  const switchSaleTab = (tabId) => {
    if (tabId === activeTabId) return
    setActiveTabId(tabId)
    setSelectedCustomerId('walk-in')
    setResumeDraft(null)
    setEditingBillId(null)
  }
  const handleDraftChange = (draftKey, hasContent) => {
    setSaleTabs(prev => prev.map(t => t.id === draftKey ? { ...t, hasContent } : t))
  }

  useEffect(() => {
    const blurNumberInputOnWheel = (event) => {
      const input = event.target
      if (input instanceof HTMLInputElement && input.type === 'number' && input === document.activeElement) {
        input.blur()
      }
    }
    document.addEventListener('wheel', blurNumberInputOnWheel, true)
    return () => document.removeEventListener('wheel', blurNumberInputOnWheel, true)
  }, [])

  const openNavigation = () => {
    navigationOpenerRef.current = document.activeElement
    setSidebarOpen(true)
  }

  const closeNavigation = (changedPage = false) => {
    setSidebarOpen(false)
    requestAnimationFrame(() => {
      const opener = navigationOpenerRef.current
      const target = navigationReturnTarget(opener, menuButtonRef.current, { changedPage, doc: document })
      target?.focus()
    })
  }

  useEffect(() => {
    if (!token || !user || authLoading || isSidebarOpen) return undefined
    const onKeyDown = createTripleRightShortcut(openNavigation, {
      canOpen: () => !document.querySelector('[aria-modal="true"]'),
    })
    const onShiftTab = (event) => {
      if (event.key !== 'Tab' || !event.shiftKey || event.repeat || event.isComposing ||
          event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented ||
          document.querySelector('[aria-modal="true"]')) return
      event.preventDefault()
      event.stopPropagation()
      openNavigation()
    }
    document.addEventListener('keydown', onShiftTab, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onShiftTab, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [token, user, authLoading, isSidebarOpen])

  useDocumentLanguage(language)

  useEffect(() => {
    localStorage.setItem('katasys-language', language)
  }, [language])

  const can = (permission, action = 'view') => user?.role === 'admin' || hasModulePermission(user?.permissions, permission, action) || permission === 'settings' && action === 'view' && hasModuleView(user?.permissions, 'activityHistory')
  const customers = (database.customers || []).filter((customer) => customer.active !== false)
  const suppliers = database.suppliers || []
  const savedBills = database.sales || []
  const heldBills = database.heldOrders || []
  const branchId = user?.branchId || database.business?.branchId || 'default'
  const saleDay = serverSaleDayStatus || getSaleDayStatus(database, { branchId })
  const backdate = billBackdate(chosenBillDate, saleDay.date)
  const changeBillDate = (date) => {
    setChosenBillDate(date)
    if (date) sessionStorage.setItem('katasys-bill-date', date)
    else sessionStorage.removeItem('katasys-bill-date')
  }
  const activePage = currentPage === 'notifications' ? currentPage : can(pagePermissions[currentPage])
    ? currentPage
    : pageOrder.find((page) => can(pagePermissions[page])) || 'new-sale'

  useEffect(() => {
    if (!token || !user || authLoading || currentPage !== 'new-sale' || editingBillId || backdate || !serverSaleDayStatus) return
    if (!serverSaleDayStatus.openingCompleted && !serverSaleDayStatus.closingCompleted && can('dailyClosing', 'dailyOpeningCreate')) {
      setOpeningRedirectToSale(true)
      setDailyClosingInitialTab('opening')
      setCurrentPage('closing')
    }
  }, [token, user, authLoading, currentPage, editingBillId, backdate, serverSaleDayStatus])

  const workspaceRequestRef = useRef(0)
  const refreshWorkspaceInBackground = (activeToken = token) => {
    refreshWorkspace(activeToken).catch((error) => {
      setOperationError(`Saved. The screen could not reload its data: ${error.message}`)
    })
  }

  const refreshWorkspace = async (activeToken = token) => {
    const request = ++workspaceRequestRef.current
    const workspace = await getWorkspace(activeToken)
    if (request !== workspaceRequestRef.current) return workspace.database
    setDatabase({ ...createEmptyDatabase(), ...workspace.database })
    setUser(workspace.user)
    setSyncEnabled(workspace.syncProtocolVersion === 2)
    setWorkspaceRevision(workspace.syncRevision || 0)
    setLanguage(workspace.language === 'ur' ? 'ur' : 'en')
    try { setServerSaleDayStatus(await fetchSaleDayStatus(activeToken)) } catch { setServerSaleDayStatus(null) }
    return workspace.database
  }

  useEffect(() => {
    if (!token) {
      getBootstrapStatus().then((status) => {
        setLanguage(status.language === 'ur' ? 'ur' : 'en')
        setRegistrationAvailable(Boolean(status.registrationAvailable))
      }).catch(() => {})
      setAuthLoading(false)
      return undefined
    }
    let active = true
    setAuthLoading(true)
    Promise.all([getCurrentUser(token), getWorkspace(token)])
      .then(([current, workspace]) => {
        if (!active) return
        setUser(current.user)
        setSyncEnabled(workspace.syncProtocolVersion === 2)
        setWorkspaceRevision(workspace.syncRevision || 0)
        setDatabase({ ...createEmptyDatabase(), ...workspace.database })
        setLanguage(workspace.language === 'ur' ? 'ur' : 'en')
        if (current.user?.role === 'admin' || hasModuleView(current.user?.permissions, 'sales')) {
          fetchSaleDayStatus(token).then(setServerSaleDayStatus).catch(() => setServerSaleDayStatus(null))
        }
      })
      .catch((error) => {
        if (!active) return
        sessionStorage.removeItem('katasys-token')
        setToken('')
        setUser(null)
        setOperationError(error.message)
      })
      .finally(() => {
        if (active) setAuthLoading(false)
      })
    return () => { active = false }
  }, [token])

  useEffect(() => {
    if (!selectedCustomerId) setSelectedCustomerId('walk-in')
  }, [customers, selectedCustomerId])

  const handleSignIn = async (credentials) => {
    const result = credentials.registration
      ? await registerAccount(credentials)
      : await signIn(credentials)
    setRegistrationAvailable(false)
    setOperationError('')
    sessionStorage.setItem('katasys-token', result.token)
    setUser(result.user)
    setToken(result.token)
  }

  const signOut = async () => {
    try {
      await apiRequest('auth/logout', { token, method: 'POST' })
    } catch {
      // Clear the local session even if audit logging is unavailable.
    }
    sessionStorage.removeItem('katasys-token')
    changeBillDate('')
    setToken('')
    setUser(null)
    setDatabase(createEmptyDatabase())
    setCurrentReceipt(null)
  }

  const mutate = async (path, { method = 'POST', body, throwOnError = false, refresh = true } = {}) => {
    const mutationKey = `${method}:${path}:${JSON.stringify(body ?? {})}`
    return runSingleFlight(pendingMutationRef.current, mutationKey, async () => {
      setOperationError('')
      try {
        // Bulk recovery rewrites many ledgers at once, so it is the one command that still
        // insists on a clean queue before it runs.
        const queuedBeforeSave = user?.id ? await readPendingQueue(user.id) : []
        if (queuedBeforeSave.length && path.endsWith('recovery/bulk')) throw new Error('Some changes are still going to the server. Wait for them to finish before running bulk recovery.')
        const localSync = syncEnabled && !path.startsWith('admin/') && !path.endsWith('recovery/bulk')
        const result = localSync ? await saveWithLocalSync(user.id, path, { token, method, body, syncRevision: workspaceRevision }) : await apiRequest(path, { token, method, body })
        if (refresh) refreshWorkspaceInBackground(token)
        return result
      } catch (error) {
        // A rejected sync leaves this device on an old revision, so every later save would be
        // refused too. Pulling the current data back means the user can read what changed and
        // press save again instead of reloading the page by hand.
        if (error.syncRejected) { try { await refreshWorkspace(token) } catch { /* the message below already tells the user to refresh */ } }
        setOperationError(error.message)
        if (throwOnError) throw error
        return null
      }
    })
  }

  const saveLanguage = async (nextLanguage) => {
    const saved = await mutate('admin/settings', {
      method: 'PATCH',
      body: {
        ...database.settings,
        shopName: database.settings.shopName || 'Abbas Textile',
        stockThreshold: database.settings.stockThreshold || '10',
        receiptFooter: database.settings.receiptFooter || '',
        language: nextLanguage,
      },
    })
    if (saved) setLanguage(saved.language === 'ur' ? 'ur' : 'en')
    return saved
  }

  const navigateTo = (page) => {
    const pages = { 'New sale': 'new-sale', 'New customer': 'new-customer', 'Bills & receipts': 'bills', 'Customer Returns': 'returns', 'Orders & held bills': 'orders', 'Stock & products': 'stock', 'Receive stock': 'receive', 'Purchase orders': 'purchase-orders', 'Supplier return history': 'supplier-returns', 'Defects & claims': 'claims', Suppliers: 'suppliers', 'Customer khata': 'khata', 'Cheque register': 'cheques', 'Shop expenses': 'expenses', 'Daily closing': 'closing', Reports: 'reports', Settings: 'settings' }
    const nextPage = pages[page] || page || 'new-sale'
    // A failed save left its message in the banner above every page. Moving to another
    // screen means the user has left that attempt behind, so the warning goes with it.
    setOperationError('')
    if (nextPage === 'closing') setDailyClosingInitialTab('overview')
    if (nextPage === 'khata') setCustomerKhataTab('accounts')
    setCurrentPage(nextPage)
    setSidebarOpen(false)
  }

  const saveCustomer = async (customer) => {
    const saved = await mutate('customers', { body: customer })
    if (!saved) return null
    if (customerReturnPage === 'new-sale') setSelectedCustomerId(saved.id)
    setCurrentPage(customerReturnPage)
    return saved
  }

  const showInvoice = async (sale, returnPage = 'bills') => {
    try {
      const invoice = await apiRequest(`sales/${sale.id}/invoice`, { token, cache: 'no-store' })
      const receiptCheques = Array.isArray(invoice.cheques)
        ? receiptBill({ ...invoice.sale, cheques: [] }, invoice.cheques).cheques
        : receiptBill(invoice.sale, database.cheques).cheques
      setCurrentReceipt({
        ...invoice.sale,
        payments: {
          ...sale.payments,
          ...invoice.sale.payments,
          chequeDetails: invoice.sale.payments?.chequeDetails || sale.payments?.chequeDetails || sale.chequeDetails,
        },
        cheque: invoice.sale.cheque || sale.cheque,
        cheques: receiptCheques,
        customerDetails: invoice.customer,
        receiptShopName: invoice.shopName,
        receiptFooter: invoice.receiptFooter,
      })
    } catch (error) {
      setOperationError(error.message)
      setCurrentReceipt(receiptBill(sale, database.cheques))
    }
    setReceiptReturnPage(returnPage)
    setCurrentPage('bill-receipt')
  }

  const saveBill = async (bill) => {
    if (editingBillId) {
      const saved = await mutate(`sales/${editingBillId}`, { method: 'PATCH', body: { paymentPromises: bill.paymentPromises, customerId: bill.customerId, items: bill.items.map((item) => ({ lineId: item.lineId, productId: item.productId, code: item.code, name: item.name, quantity: item.quantity, price: item.price })), discount: bill.discount, payments: { cash: bill.payments?.cash, bank: bill.payments?.bank ?? bill.payments?.bankTransfer, cheque: bill.payments?.cheque }, bankDetails: bill.bankDetails, cheque: bill.cheque, padInvoiceNumber: bill.padInvoiceNumber, customerPhone: bill.customerPhone, customerAddress: bill.customerAddress }, refresh: false })
      if (!saved) return null
      refreshWorkspaceInBackground(token)
      setEditingBillId(null)
      setResumeDraft(null)
      await showInvoice(saved, 'bills')
      return saved
    }
    const saved = await mutate('sales', { body: bill, refresh: false })
    if (!saved) return null
    // The receipt is printed from what the server sent back, so the bill can go up on screen
    // at once while the rest of the workspace catches up behind it.
    refreshWorkspaceInBackground(token)
    await showInvoice(saved, 'new-sale')
    return saved
  }

  const editBill = (bill) => {
    const linkedCheques = database.cheques.filter((entry) => entry.referenceId === bill.id && entry.sourceType === 'sale')
    setEditingBillId(bill.id)
    setResumeDraft({ ...bill, cheques: linkedCheques, cheque: linkedCheques.find((entry) => entry.status !== 'Cancelled') || null })
    setSelectedCustomerId(bill.customerId || 'walk-in')
    setCurrentPage('new-sale')
  }

  const openDailyOpening = () => {
    setDailyClosingInitialTab('opening')
    setCurrentPage('closing')
  }

  const saveDailyRecord = async (record) => {
    let saved
    try {
      saved = await mutate('finance/daily-closing', { body: record, throwOnError: true })
    } catch (error) {
      await Swal.fire({ icon: 'error', title: 'Daily closing blocked', text: error.message, confirmButtonText: 'OK', confirmButtonColor: '#155b4b' })
      return null
    }
    if (saved && record.type === 'opening' && openingRedirectToSale) {
      setOpeningRedirectToSale(false)
      setDailyClosingInitialTab('overview')
      setCurrentPage('new-sale')
    }
    return saved
  }

  const changeStatus = (path, status, details = {}) => mutate(path, { method: 'PATCH', body: { status, ...details } })

  const openNotification = async (notification) => {
    const targets = {
      cheque: 'cheques',
      'cheque-reminder': 'cheques',
      purchase: 'receive',
      'stock-adjustment': 'stock',
      'stock-audit': 'stock',
      'supplier-return': 'supplier-returns',
      return: 'returns',
      payment: 'khata',
      expense: 'expenses',
      'finance-entry': 'expenses',
      'daily-closing': 'closing',
      product: 'stock',
      claim: 'claims',
      order: 'orders',
      customer: 'khata',
      'payment-promise': 'khata',
      supplier: 'suppliers',
      'supplier-payment': 'suppliers',
      settings: 'settings',
      'bank-account': 'closing',
      'bank-transaction': 'closing',
    }
    if (notification.relatedType === 'sale' && notification.relatedId) {
      await showInvoice({ id: notification.relatedId }, 'bills')
      return
    }
    if (notification.relatedType === 'payment-promise') {
      setCustomerKhataTab('promises')
      setCurrentPage('khata')
      return
    }
    setCurrentPage(targets[notification.relatedType] || 'notifications')
  }

  const showStatement = async (type, id) => {
    setOperationError('')
    try {
      const statement = await apiRequest(`${type === 'supplier' ? 'suppliers' : 'customers'}/${id}/statement`, { token })
      setCurrentStatement({ type, statement })
    } catch (error) {
      setOperationError(error.message)
    }
  }

  const saveStockAudit = async (audit) => mutate('products/stock-audit', {
    body: audit,
    throwOnError: true,
  })

  const updateStockProduct = async (id, changes) => {
    const saved = await mutate(`products/${id}`, { method: 'PATCH', body: changes, throwOnError: true })
    // The awaited workspace refresh is authoritative for every screen.
    return saved
  }

  const saveDelivery = async (delivery) => {
    const saved = await (delivery.purchaseId
      ? mutate(`purchases/${delivery.purchaseId}`, { method: 'PATCH', body: delivery, throwOnError: true })
      : mutate('purchases', { body: delivery, throwOnError: true }))
    // Includes added/deleted batch records, purchases and supplier balances.
    return saved
  }

  if (authLoading) return <main className="min-h-screen grid place-items-center text-[#52645c]">Connecting to KataSys…</main>
  if (!token || !user) return <SignIn onSignIn={handleSignIn} registrationAvailable={registrationAvailable} />

  return <>
    <Header user={user} token={token} showNotifications={can('notifications')} canManageNotifications={can('notifications', 'manage')} menuButtonRef={menuButtonRef} onMenuClick={openNavigation} onSignOut={signOut} onViewAllNotifications={() => setCurrentPage('notifications')} onOpenNotification={openNotification} />
    {operationError && <div className="mx-auto max-w-[1680px] px-4 sm:px-6 lg:px-12 pt-4"><p className="p-3 rounded-lg bg-red-50 text-red-700 text-sm" role="alert">{operationError}</p></div>}
    {syncEnabled && <SyncStatus owner={user.id} token={token} onRecovered={async () => { await refreshWorkspace(token); setSyncRevision((value) => value + 1) }} />}
    <ErrorBoundary>
    <Suspense key={syncRevision} fallback={<main className="min-h-[55vh] grid place-items-center text-[#52645c]">Loading page…</main>}>
    {activePage === 'notifications' ? <NotificationsPage token={token} canManage={can('notifications', 'manage')} onOpenNotification={openNotification} />
      : activePage === 'bill-receipt' && currentReceipt ? <BillReceipt bill={currentReceipt} products={database.products} onClose={() => navigateTo(receiptReturnPage)} />
      : activePage === 'new-customer' ? <NewCustomer onCancel={() => setCurrentPage(customerReturnPage)} onSave={saveCustomer} />
      : activePage === 'bills' ? <BillsReceipts bills={savedBills} customers={customers} products={database.products} cheques={database.cheques} returns={database.returns || []} onNewSale={() => navigateTo('New sale')} onEditBill={editBill} onViewInvoice={(sale) => showInvoice(sale, 'bills')} onUpdateReceipt={(id, details) => mutate(`sales/${id}/receipt`, { method: 'PATCH', body: details, throwOnError: true })} onUpdateBill={(id, details) => mutate(`sales/${id}`, { method: 'PATCH', body: details, throwOnError: true })} />
      : activePage === 'returns' ? <CustomerReturns bills={savedBills} customers={customers} returns={database.returns} onReturnProcessed={(input) => mutate('returns/customers', { body: input })} />
      : activePage === 'orders' ? <OrdersHeld bills={heldBills} customers={customers} onResume={async (bill) => { const resumed = await mutate(`orders/${bill.id}/resume`); if (resumed) { setResumeDraft(resumed); setCurrentPage('new-sale') } }} onDiscard={(id) => mutate(`orders/${id}/cancel`)} onDeliver={(id, delivery) => mutate(`orders/${id}/deliver`, { body: delivery })} onComplete={async (bill) => { const sale = await mutate(`orders/${bill.id}/complete`); if (sale?.id) await showInvoice(sale, 'orders') }} />
      : activePage === 'stock' ? <StockProducts products={database.products} suppliers={suppliers} onReceiveStock={() => navigateTo('Receive stock')} onSaveAudit={saveStockAudit} onAddDefectiveStock={can('stock', 'edit') ? (input) => mutate('products/defective', { body: input, throwOnError: true }) : undefined} onUpdateProduct={can('stock', 'edit') ? updateStockProduct : undefined} onDeleteProduct={can('stock', 'delete') ? (id) => mutate(`products/${id}`, { method: 'DELETE', throwOnError: true }) : undefined} />
      : activePage === 'receive' ? <ReceiveStock suppliers={suppliers} products={database.products} purchases={database.purchases} cheques={database.cheques} onSave={saveDelivery} tanTypes={database.tanTypes || []} onAddTanType={(name) => mutate('purchases/tan-types', { body: { name }, throwOnError: true })} />
      : activePage === 'purchase-orders' ? <PurchaseOrders suppliers={suppliers} products={database.products} orders={database.purchaseOrders || []} banks={database.bankAccounts || []} tanTypes={database.tanTypes || []} onAddTanType={(name) => mutate('purchases/tan-types', { body: { name }, throwOnError: true })} onCreate={(input) => mutate('purchases/orders', { body: input, throwOnError: true })} onReceive={(id, input) => mutate(`purchases/orders/${id}/receive`, { body: input, throwOnError: true })} onUpdate={(id, changes) => mutate(`purchases/orders/${id}`, { method: 'PATCH', body: changes, throwOnError: true })} onDelete={can('purchases', 'delete') ? (id) => mutate(`purchases/orders/${id}`, { method: 'DELETE', throwOnError: true }) : undefined} />
      : activePage === 'supplier-returns' ? <SupplierReturns suppliers={suppliers} products={database.products} purchases={database.purchases} returns={database.supplierReturns} onSubmit={(input) => mutate('returns/suppliers', { body: input, throwOnError: true })} />
      : activePage === 'claims' ? <Claims claims={database.claims} products={database.products} suppliers={suppliers} customers={customers} onCreate={(input) => mutate('claims', { body: input })} onAddDefectiveStock={can('stock', 'edit') ? (input) => mutate('products/defective', { body: input, throwOnError: true }) : undefined} onStatusChange={(id, status) => changeStatus(`claims/${id}/status`, status)} onUpdateDetails={(id, details) => mutate(`claims/${id}`, { method: 'PATCH', body: details })} />
      : activePage === 'suppliers' ? <Suppliers suppliers={suppliers} products={database.products} purchases={database.purchases} payments={database.payments} returns={database.supplierReturns} claims={database.claims} cheques={database.cheques} onCreate={(supplier) => mutate('suppliers', { body: supplier })} onUpdate={(id, supplier) => mutate(`suppliers/${id}`, { method: 'PATCH', body: supplier, throwOnError: true })} onDelete={(id) => mutate(`suppliers/${id}`, { method: 'DELETE', throwOnError: true })} onPayment={(payment) => mutate(`suppliers/${payment.accountId}/payments`, { body: payment })} onStatement={(id) => showStatement('supplier', id)} />
      : activePage === 'khata' ? <CustomerKhata customers={database.customers} banks={database.bankAccounts || []} businessDate={saleDay.date || new Date().toISOString().slice(0, 10)} canEdit={can('customers', 'edit')} canDelete={can('customers', 'delete')} onUpdateCustomer={(id, changes) => mutate(`customers/${id}`, { method: 'PATCH', body: changes, throwOnError: true })} onDeleteCustomer={(id) => mutate(`customers/${id}`, { method: 'DELETE', throwOnError: true })} payments={database.payments} accountAdjustments={database.accountAdjustments || []} sales={savedBills} returns={database.returns} installments={database.installments} onNewCustomer={() => { setCustomerReturnPage('khata'); setCurrentPage('new-customer') }} onPayment={(payment) => mutate(`customers/${payment.accountId}/payments`, { body: payment, throwOnError: true })} onBalanceAdjustment={(input) => mutate(`customers/${input.accountId}/adjustments`, { body: input, throwOnError: true })} onBulkRecovery={(input) => mutate('customers/recovery/bulk', { body: input })} onInstallmentPayment={(id, payment) => mutate(`customers/installments/${id}/payments`, { body: payment })} onStatement={(id) => showStatement('customer', id)} activeTab={customerKhataTab} onTabChange={setCustomerKhataTab} onSavePromises={(saleId, paymentPromises) => mutate('customers/payment-promises/' + saleId, { method: 'PATCH', body: { paymentPromises }, throwOnError: true })} />
      : activePage === 'cheques' ? <ChequeRegister cheques={database.cheques} customers={customers} suppliers={suppliers} banks={database.bankAccounts || []} onCreate={(cheque) => mutate('cheques', { body: cheque })} onReplace={(id, details) => mutate(`cheques/${id}/replace`, { body: details, throwOnError: true })} onSettleAndReplace={(id, details) => mutate(`cheques/${id}/settle-and-replace`, { body: details, throwOnError: true })} onStatusChange={(id, status, details) => changeStatus(`cheques/${id}/status`, status, details)} onUpdateDetails={(id, details) => mutate(`cheques/${id}/details`, { method: 'PATCH', body: details, throwOnError: true })} onDelete={(id) => mutate(`cheques/${id}`, { method: 'DELETE', throwOnError: true })} />
      : activePage === 'expenses' ? <ShopExpenses expenses={database.expenses} financeEntries={database.financeEntries} onCreate={(entry) => mutate('finance/entries', { body: entry })} onUpdate={can('finance', 'edit') ? (id, changes) => mutate(`finance/expenses/${id}`, { method: 'PATCH', body: changes, throwOnError: true }) : undefined} />
      : activePage === 'closing' ? <DailyClosing database={database} user={user} branchId={branchId} initialTab={dailyClosingInitialTab} onSave={saveDailyRecord} onDelete={(id) => mutate(`finance/daily-closing/${id}`, { method: 'DELETE' })} onReviewStock={() => navigateTo('stock')} onAddBank={(account) => mutate('finance/banks', { body: account })} onUpdateBank={(id, changes) => mutate(`finance/banks/${id}`, { method: 'PATCH', body: changes })} onSaveBankBalances={(input) => mutate('finance/banks/balances', { body: input })} onRecordBankTransaction={(id, transaction) => mutate(`finance/banks/${id}/transactions`, { body: transaction })} onCreateCheque={(cheque) => mutate('cheques', { body: cheque })} onUpdateChequeStatus={(id, status, details) => mutate(`cheques/${id}/status`, { method: 'PATCH', body: { status, ...details } })} onUpdateChequeDetails={(id, details) => mutate(`cheques/${id}/details`, { method: 'PATCH', body: details })} />
      : activePage === 'reports' ? <Reports bills={savedBills} customers={customers} database={database} token={token} permissions={user.permissions} />
      : activePage === 'settings' ? <Settings backupData={database} products={database.products} settings={database.settings} token={token} currentUserId={user.id} language={language} canManageSettings={user.role === 'admin' || hasModuleView(user.permissions, 'settings')} canEditSettings={user.role === 'admin' || hasModulePermission(user.permissions, 'settings', 'edit')} canManageLanguage={user.role === 'admin'} canViewActivity={can('activityHistory')} canExportActivity={user.role === 'admin' || hasModulePermission(user.permissions, 'activityHistory', 'export')} onSaveLanguage={saveLanguage} onChangePassword={(passwords) => changePassword(token, passwords)} canBackup={user.role === 'admin' || user.permissions?.admin} onSaveSettings={(settings) => mutate('admin/settings', { method: 'PATCH', body: settings })} onImport={(backup) => mutate('admin/backup/restore', { body: { backup } })} />
      : !editingBillId && !backdate && !saleDay.canCreateSale ? <SaleAccessGate status={saleDay} onOpenDailyOpening={openDailyOpening} onEnterOldBill={() => changeBillDate(shiftDate(saleDay.date, -1))} />
      : <>
          {!editingBillId && <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 8px 0', overflowX: 'auto', background: 'var(--bg-secondary, #f5f5f5)' }}>
            {saleTabs.map(tab => (
              <div key={tab.id} onClick={() => switchSaleTab(tab.id)} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 12px', borderRadius: '8px 8px 0 0', cursor: 'pointer', fontSize: 13, fontWeight: tab.id === activeTabId ? 600 : 400, background: tab.id === activeTabId ? 'var(--bg-primary, #fff)' : 'transparent', color: tab.id === activeTabId ? 'var(--text-primary, #111)' : 'var(--text-secondary, #666)', whiteSpace: 'nowrap' }}>
                {tab.hasContent ? '●' : '○'} {tab.label}
                {saleTabs.length > 1 && <span onClick={(e) => { e.stopPropagation(); closeSaleTab(tab.id) }} style={{ marginLeft: 4, cursor: 'pointer', opacity: 0.5, fontSize: 11 }}>✕</span>}
              </div>
            ))}
            <div onClick={addSaleTab} style={{ padding: '6px 10px', cursor: 'pointer', fontSize: 16, opacity: 0.5 }}>+</div>
          </div>}
          <NewSale key={editingBillId || activeTabId} businessDate={saleDay.date} backdate={editingBillId ? '' : backdate} backdateClosed={Boolean(backdate) && getSaleDayStatus(database, { date: backdate, branchId }).closingCompleted} onBackdateChange={changeBillDate} customers={customers} suppliers={suppliers} products={database.products} bills={savedBills} returns={database.returns} selectedCustomerId={selectedCustomerId} onCustomerChange={setSelectedCustomerId} onNewCustomer={can('customers') ? () => { setCustomerReturnPage('new-sale'); setCurrentPage('new-customer') } : undefined} canSeeCost={can('reports', 'financialView')} onSaveBill={saveBill} onHoldBill={(order) => mutate('orders', { body: order })} initialDraft={resumeDraft} editingBillId={editingBillId} onDraftLoaded={() => setResumeDraft(null)} draftKey={editingBillId ? null : activeTabId} onDraftChange={handleDraftChange} />
        </>}
    </Suspense>
    </ErrorBoundary>
    <Footer />
    {currentStatement && <AccountStatement type={currentStatement.type} statement={currentStatement.statement} products={database.products} onClose={() => setCurrentStatement(null)} />}
    {isSidebarOpen && <Sidebar activePage={activePage} permissions={user.permissions} role={user.role} onClose={() => closeNavigation()} onNavigate={(page) => { navigateTo(page); closeNavigation(true) }} />}
  </>
}
