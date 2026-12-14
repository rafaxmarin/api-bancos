'use client';

import { useEffect, useState } from 'react';

function fmtBs(val) {
  return `Bs. ${Number(val || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function SimulatorDashboard() {
  const [simConfig, setSimConfig] = useState(null);
  const [simState, setSimState] = useState(null);
  const [activeTab, setActiveTab] = useState('users');
  const [histTab, setHistTab] = useState('hc2p');
  const [outReq, setOutReq] = useState('{}');
  const [outRes, setOutRes] = useState('{}');
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);

  // C2P form
  const [c2pType, setC2pType] = useState('compra');
  const [c2pCustomer, setC2pCustomer] = useState('V12345678');
  const [c2pAmount, setC2pAmount] = useState('150.00');
  const [c2pInvoice, setC2pInvoice] = useState('500123');
  const [c2pOtp, setC2pOtp] = useState('');
  const [c2pRef, setC2pRef] = useState('');

  // Card form
  const [cardNumber, setCardNumber] = useState('5012345678901234');
  const [cardAccountType, setCardAccountType] = useState('CC');
  const [cardAmount, setCardAmount] = useState('320.50');
  const [cardOtp, setCardOtp] = useState('');
  const [cardInvoice, setCardInvoice] = useState('600456');

  // Search form
  const [searchKind, setSearchKind] = useState('c2p');
  const [searchRef, setSearchRef] = useState('');

  // Topup / Balance form
  const [topupTarget, setTopupTarget] = useState('account');
  const [topupCustomer, setTopupCustomer] = useState('V12345678');
  const [topupAccount, setTopupAccount] = useState('');
  const [topupCard, setTopupCard] = useState('4532123456789012');
  const [topupMode, setTopupMode] = useState('add');
  const [topupAmount, setTopupAmount] = useState('10000');

  // New customer form
  const [newCustId, setNewCustId] = useState('');
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('58414');
  const [newCustAccType, setNewCustAccType] = useState('CC');
  const [newCustBalance, setNewCustBalance] = useState('25000');

  // Fake transaction form
  const [fakeKind, setFakeKind] = useState('c2p');
  const [fakeCustomer, setFakeCustomer] = useState('V12345678');
  const [fakeCard, setFakeCard] = useState('5012345678901234');
  const [fakeC2pType, setFakeC2pType] = useState('compra');
  const [fakeBankId, setFakeBankId] = useState('105');
  const [fakeAmount, setFakeAmount] = useState('5000.00');
  const [fakeRef, setFakeRef] = useState('');
  const [fakeInvoice, setFakeInvoice] = useState('');
  const [fakeConcept, setFakeConcept] = useState('Pago simulado desde panel');
  const [fakeDate, setFakeDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [fakeUpdateBalances, setFakeUpdateBalances] = useState(true);

  async function loadState() {
    const res = await fetch('/sim/state', { cache: 'no-store' });
    const data = await res.json();
    setSimConfig(data.config);
    setSimState(data.state);
  }

  useEffect(() => {
    loadState();
  }, []);

  function showNotice(type, text) {
    setFeedback({ type, text });
  }

  async function apiEncrypt(text) {
    const res = await fetch('/sim/encrypt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    const data = await res.json();
    return data.encrypted;
  }

  function merchantIdentify(camel = false) {
    const base = {
      integratorId: simConfig.integratorId,
      merchantId: simConfig.merchantId,
      terminalId: simConfig.terminalId,
    };
    return camel ? { merchantIdentify: base } : { merchant_identify: base };
  }

  function clientIdentify(camel = false) {
    if (camel) {
      return {
        clientIdentify: {
          ipAddress: '127.0.0.1',
          browserAgent: 'NextSimulator/1.0',
          mobile: { manufacturer: 'Simulator' },
        },
      };
    }
    return {
      client_identify: {
        ipaddress: '127.0.0.1',
        browser_agent: 'NextSimulator/1.0',
        mobile: { manufacturer: 'Simulator' },
      },
    };
  }

  async function callMercantil(path, body) {
    setBusy(true);
    setFeedback(null);
    try {
      setOutReq(JSON.stringify(body, null, 2));
      const res = await fetch(`/mercantil-banco/sandbox/v1${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-IBM-Client-ID': simConfig.clientId,
        },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      setOutRes(JSON.stringify(data, null, 2));
      await loadState();
      return data;
    } finally {
      setBusy(false);
    }
  }

  async function handleTopup(e, overridePayload = null) {
    if (e) e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const payload = overridePayload || {
        target: topupTarget,
        customerId: topupCustomer,
        accountNumber: topupAccount,
        cardNumber: topupCard,
        mode: topupMode,
        amount: Number(topupAmount),
      };
      setOutReq(JSON.stringify(payload, null, 2));
      const res = await fetch('/sim/topup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      setOutRes(JSON.stringify(data, null, 2));
      if (!res.ok) {
        showNotice('err', data.error || 'Error actualizando saldo.');
      } else {
        showNotice('ok', data.message || 'Saldo actualizado correctamente.');
        await loadState();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCustomer(e) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const payload = {
        customerId: newCustId,
        name: newCustName,
        phoneNumber: newCustPhone,
        accountType: newCustAccType,
        balance: Number(newCustBalance),
      };
      setOutReq(JSON.stringify(payload, null, 2));
      const res = await fetch('/sim/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      setOutRes(JSON.stringify(data, null, 2));
      if (!res.ok) {
        showNotice('err', data.error || 'No se pudo crear el usuario.');
      } else {
        showNotice('ok', data.message);
        setNewCustId('');
        setNewCustName('');
        setNewCustPhone('58414');
        await loadState();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleFakeTransaction(e) {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const payload = {
        kind: fakeKind,
        customerId: fakeCustomer,
        cardNumber: fakeCard,
        trxType: fakeC2pType,
        bankId: Number(fakeBankId),
        amount: Number(fakeAmount),
        paymentReference: fakeRef,
        invoiceNumber: fakeInvoice,
        concept: fakeConcept,
        trxDate: fakeDate,
        updateBalances: fakeUpdateBalances,
      };
      setOutReq(JSON.stringify(payload, null, 2));
      const res = await fetch('/sim/fake-transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      setOutRes(JSON.stringify(data, null, 2));
      if (!res.ok) {
        showNotice('err', data.error || 'No se pudo crear la transacción.');
      } else {
        showNotice(
          'ok',
          `Transacción (${fakeKind.toUpperCase()}) creada con éxito. Referencia: ${data.reference} — Monto: ${fmtBs(fakeAmount)}`
        );
        setFakeRef('');
        if (fakeKind === 'c2p') setHistTab('hc2p');
        if (fakeKind === 'transfer') setHistTab('htransfers');
        if (fakeKind === 'card') setHistTab('hcards');
        await loadState();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleScp() {
    const cust = simState.customers.find((c) => c.customerId === c2pCustomer);
    if (!cust) return;
    const body = {
      ...merchantIdentify(),
      ...clientIdentify(),
      transaction_scpInfo: {
        destination_id: await apiEncrypt(cust.customerId),
        destination_mobile_number: await apiEncrypt(cust.phoneNumber),
      },
    };
    const res = await callMercantil('/mobile-payment/scp', body);
    if (res.simulator_hint?.otp_code) setC2pOtp(res.simulator_hint.otp_code);
  }

  async function handleC2p() {
    const cust = simState.customers.find((c) => c.customerId === c2pCustomer);
    if (!cust) return;
    const body = {
      ...merchantIdentify(),
      ...clientIdentify(),
      transaction_c2p: {
        amount: Number(c2pAmount),
        currency: 'ves',
        destination_bank_id: 105,
        destination_id: await apiEncrypt(cust.customerId),
        destination_mobile_number: await apiEncrypt(cust.phoneNumber),
        origin_mobile_number: await apiEncrypt(simConfig.phoneNumber),
        payment_reference: c2pType === 'anulacion' ? c2pRef : '',
        trx_type: c2pType,
        payment_method: c2pType === 'vuelto' ? 'p2p' : 'c2p',
        invoice_number: c2pInvoice,
        twofactor_auth: c2pType === 'compra' ? await apiEncrypt(c2pOtp) : '',
      },
    };
    const res = await callMercantil('/payment/c2p', body);
    if (res.transaction_c2p_response?.payment_reference) {
      setC2pRef(res.transaction_c2p_response.payment_reference);
    }
  }

  async function handleGetAuth() {
    const card = simState.cards.find((c) => c.cardNumber === cardNumber);
    if (!card) return;
    const body = {
      ...merchantIdentify(),
      ...clientIdentify(),
      transaction_authInfo: {
        trx_type: 'solaut',
        payment_method: 'tdd',
        customer_id: card.customerId,
        card_number: card.cardNumber,
      },
    };
    const res = await callMercantil('/payment/getauth', body);
    if (res.simulator_hint?.otp_code) setCardOtp(res.simulator_hint.otp_code);
  }

  async function handleCardPay() {
    const card = simState.cards.find((c) => c.cardNumber === cardNumber);
    if (!card) return;
    const trx = {
      trx_type: 'compra',
      payment_method: card.type,
      customer_id: card.customerId,
      card_number: card.cardNumber,
      expiration_date: card.expirationDate,
      cvv: await apiEncrypt(card.cvv),
      currency: 'ves',
      amount: Number(cardAmount),
      invoice_number: cardInvoice,
    };
    if (card.type === 'tdd') {
      trx.account_type = cardAccountType;
      trx.twofactor_auth = await apiEncrypt(cardOtp);
    }
    await callMercantil('/payment/pay', {
      ...merchantIdentify(),
      ...clientIdentify(),
      transaction: trx,
    });
  }

  async function handleSearch() {
    const ref = searchRef.trim();
    if (searchKind === 'c2p') {
      await callMercantil('/mobile-payment/search', {
        ...merchantIdentify(),
        ...clientIdentify(),
        search_by: { currency: 'ves', payment_reference: ref },
      });
    } else if (searchKind === 'td') {
      await callMercantil('/payment/search', {
        ...merchantIdentify(),
        ...clientIdentify(),
        search_by: { search_criteria: ref ? 'unique' : 'all', payment_reference: ref },
      });
    } else {
      await callMercantil('/payment/transfer-search', {
        ...merchantIdentify(true),
        ...clientIdentify(true),
        transferSearchBy: {
          account: await apiEncrypt(simState.merchant.accountNumber),
          paymentReference: ref,
          transactionType: 1,
        },
      });
    }
  }

  async function handleReset() {
    setBusy(true);
    try {
      await fetch('/sim/reset', { method: 'POST' });
      await loadState();
      showNotice('ok', 'Datos del simulador restablecidos al estado inicial.');
    } finally {
      setBusy(false);
    }
  }

  if (!simConfig || !simState) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: '#607080' }}>
        Cargando Simulador Banco Mercantil...
      </div>
    );
  }

  const selectedTopupCust = simState.customers.find((c) => c.customerId === topupCustomer) || simState.customers[0];
  const tdcCards = simState.cards.filter((c) => c.type === 'tdc');

  return (
    <>
      <header>
        <div>
          <h1>Simulador — API Banco Mercantil (Next.js)</h1>
          <div className="subtitle">
            Base URL: {simConfig.baseUrl} | Almacenamiento: {simConfig.storageMode.toUpperCase()}
          </div>
        </div>
        <div className="header-actions">
          <button className="btn btn-outline" onClick={loadState} disabled={busy}>Actualizar</button>
          <button className="btn btn-orange" onClick={handleReset} disabled={busy}>Resetear Datos</button>
        </div>
      </header>

      <main>
        <section>
          <div className="card">
            <h2>Consola de Simulación y Pruebas</h2>

            <div className="tabs">
              <button className={`tab ${activeTab === 'users' ? 'active' : ''}`} onClick={() => setActiveTab('users')}>
                Usuarios y Saldos
              </button>
              <button className={`tab ${activeTab === 'fake' ? 'active' : ''}`} onClick={() => setActiveTab('fake')}>
                Crear Transacción Ficticia
              </button>
              <button className={`tab ${activeTab === 'c2p' ? 'active' : ''}`} onClick={() => setActiveTab('c2p')}>
                API C2P + SCP
              </button>
              <button className={`tab ${activeTab === 'cards' ? 'active' : ''}`} onClick={() => setActiveTab('cards')}>
                API Tarjetas
              </button>
              <button className={`tab ${activeTab === 'search' ? 'active' : ''}`} onClick={() => setActiveTab('search')}>
                API Búsquedas
              </button>
            </div>

            {feedback && (
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 6,
                  marginBottom: 12,
                  fontSize: '0.86rem',
                  fontWeight: 600,
                  background: feedback.type === 'ok' ? 'var(--ok-bg)' : 'var(--err-bg)',
                  color: feedback.type === 'ok' ? 'var(--ok)' : 'var(--err)',
                }}
              >
                {feedback.text}
              </div>
            )}

            {/* TAB USUARIOS Y SALDOS */}
            {activeTab === 'users' && (
              <div>
                <form onSubmit={handleTopup} style={{ marginBottom: 18 }}>
                  <div className="form-grid">
                    <div className="form-group">
                      <label>Destino del saldo</label>
                      <select value={topupTarget} onChange={(e) => setTopupTarget(e.target.value)}>
                        <option value="account">Cuenta de usuario</option>
                        <option value="merchant">Cuenta del Comercio</option>
                        <option value="card">Crédito disponible de TDC</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Acción</label>
                      <select value={topupMode} onChange={(e) => setTopupMode(e.target.value)}>
                        <option value="add">Sumar al saldo actual (+)</option>
                        <option value="set">Fijar saldo exacto (=)</option>
                      </select>
                    </div>

                    {topupTarget === 'account' && (
                      <>
                        <div className="form-group">
                          <label>Usuario</label>
                          <select
                            value={topupCustomer}
                            onChange={(e) => {
                              setTopupCustomer(e.target.value);
                              setTopupAccount('');
                            }}
                          >
                            {simState.customers.map((c) => (
                              <option key={c.customerId} value={c.customerId}>
                                {c.name} ({c.customerId})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="form-group">
                          <label>Cuenta</label>
                          <select
                            value={topupAccount || selectedTopupCust?.accounts?.[0]?.accountNumber || ''}
                            onChange={(e) => setTopupAccount(e.target.value)}
                          >
                            {(selectedTopupCust?.accounts || []).map((a) => (
                              <option key={a.accountNumber} value={a.accountNumber}>
                                {a.accountType} — {a.accountNumber} ({fmtBs(a.balance)})
                              </option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}

                    {topupTarget === 'card' && (
                      <div className="form-group full">
                        <label>Tarjeta de Crédito (TDC)</label>
                        <select value={topupCard} onChange={(e) => setTopupCard(e.target.value)}>
                          {tdcCards.map((c) => (
                            <option key={c.cardNumber} value={c.cardNumber}>
                              {c.label} — Disp: {fmtBs(c.availableCredit)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="form-group full">
                      <label>Monto (Bs.)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={topupAmount}
                        onChange={(e) => setTopupAmount(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                  <div className="actions-row">
                    <button type="submit" className="btn" disabled={busy}>
                      {busy ? 'Guardando...' : 'Aplicar Saldo'}
                    </button>
                  </div>
                </form>

                <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '16px 0' }} />

                <h3 style={{ margin: '0 0 10px', fontSize: '0.95rem', color: 'var(--navy)' }}>
                  Directorio de Usuarios (recarga rápida)
                </h3>
                <table style={{ marginBottom: 18 }}>
                  <thead>
                    <tr>
                      <th>Usuario</th>
                      <th>Teléfono</th>
                      <th>Cuentas y Saldos</th>
                      <th>Recarga rápida</th>
                    </tr>
                  </thead>
                  <tbody>
                    {simState.customers.map((c) => (
                      <tr key={c.customerId}>
                        <td>
                          <strong>{c.name}</strong><br />
                          <span className="mono muted">{c.customerId}</span>
                        </td>
                        <td className="mono">{c.phoneNumber}</td>
                        <td>
                          {c.accounts.map((a) => (
                            <div key={a.accountNumber}>
                              <span className="badge badge-ok">{a.accountType}</span>{' '}
                              <strong>{fmtBs(a.balance)}</strong>
                            </div>
                          ))}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                              disabled={busy}
                              onClick={() =>
                                handleTopup(null, {
                                  target: 'account',
                                  customerId: c.customerId,
                                  accountNumber: c.accounts[0]?.accountNumber,
                                  mode: 'add',
                                  amount: 10000,
                                })
                              }
                            >
                              +10k
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                              disabled={busy}
                              onClick={() =>
                                handleTopup(null, {
                                  target: 'account',
                                  customerId: c.customerId,
                                  accountNumber: c.accounts[0]?.accountNumber,
                                  mode: 'add',
                                  amount: 50000,
                                })
                              }
                            >
                              +50k
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <hr style={{ border: 'none', borderTop: '1px solid var(--border)', margin: '16px 0' }} />

                <h3 style={{ margin: '0 0 10px', fontSize: '0.95rem', color: 'var(--navy)' }}>
                  Crear Nuevo Usuario Simulado
                </h3>
                <form onSubmit={handleCreateCustomer}>
                  <div className="form-grid">
                    <div className="form-group">
                      <label>Cédula / RIF</label>
                      <input
                        type="text"
                        placeholder="V25123456"
                        value={newCustId}
                        onChange={(e) => setNewCustId(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Nombre completo</label>
                      <input
                        type="text"
                        placeholder="Pedro Silva"
                        value={newCustName}
                        onChange={(e) => setNewCustName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Teléfono (58...)</label>
                      <input
                        type="text"
                        placeholder="584141112233"
                        value={newCustPhone}
                        onChange={(e) => setNewCustPhone(e.target.value)}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Tipo de cuenta</label>
                      <select value={newCustAccType} onChange={(e) => setNewCustAccType(e.target.value)}>
                        <option value="CC">CC (Cuenta Corriente)</option>
                        <option value="CA">CA (Cuenta de Ahorros)</option>
                      </select>
                    </div>
                    <div className="form-group full">
                      <label>Saldo inicial (Bs.)</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={newCustBalance}
                        onChange={(e) => setNewCustBalance(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="actions-row">
                    <button type="submit" className="btn btn-orange" disabled={busy}>
                      Crear Usuario
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB CREAR TRANSACCIÓN FICTICIA */}
            {activeTab === 'fake' && (
              <form onSubmit={handleFakeTransaction}>
                <div className="form-grid">
                  <div className="form-group">
                    <label>Tipo de transacción</label>
                    <select value={fakeKind} onChange={(e) => setFakeKind(e.target.value)}>
                      <option value="c2p">Pago Móvil (C2P)</option>
                      <option value="transfer">Transferencia Bancaria</option>
                      <option value="card">Pago con Tarjeta (TDD / TDC)</option>
                    </select>
                  </div>

                  {fakeKind !== 'card' ? (
                    <div className="form-group">
                      <label>Cliente emisor</label>
                      <select value={fakeCustomer} onChange={(e) => setFakeCustomer(e.target.value)}>
                        {simState.customers.map((c) => (
                          <option key={c.customerId} value={c.customerId}>
                            {c.name} ({c.customerId}) — {fmtBs(c.accounts[0]?.balance)}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="form-group">
                      <label>Tarjeta</label>
                      <select value={fakeCard} onChange={(e) => setFakeCard(e.target.value)}>
                        {simState.cards.map((c) => (
                          <option key={c.cardNumber} value={c.cardNumber}>
                            {c.label} [{c.cardNumber}]
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {fakeKind === 'c2p' && (
                    <div className="form-group">
                      <label>Modalidad C2P</label>
                      <select value={fakeC2pType} onChange={(e) => setFakeC2pType(e.target.value)}>
                        <option value="compra">Compra (Cliente → Comercio)</option>
                        <option value="vuelto">Vuelto P2P (Comercio → Cliente)</option>
                      </select>
                    </div>
                  )}

                  {(fakeKind === 'c2p' || fakeKind === 'transfer') && (
                    <div className="form-group">
                      <label>Banco emisor</label>
                      <select value={fakeBankId} onChange={(e) => setFakeBankId(e.target.value)}>
                        <option value="105">0105 — Banco Mercantil</option>
                        <option value="134">0134 — Banesco</option>
                        <option value="102">0102 — Banco de Venezuela</option>
                        <option value="108">0108 — BBVA Provincial</option>
                        <option value="191">0191 — BNC</option>
                        <option value="172">0172 — Bancamiga</option>
                      </select>
                    </div>
                  )}

                  <div className="form-group">
                    <label>Monto (Bs.)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={fakeAmount}
                      onChange={(e) => setFakeAmount(e.target.value)}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Referencia (opcional — vacía se autogenera)</label>
                    <input
                      type="text"
                      placeholder="Ej. 000999888777"
                      value={fakeRef}
                      onChange={(e) => setFakeRef(e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label>Fecha (YYYY-MM-DD)</label>
                    <input
                      type="date"
                      value={fakeDate}
                      onChange={(e) => setFakeDate(e.target.value)}
                      required
                    />
                  </div>

                  {fakeKind === 'transfer' ? (
                    <div className="form-group">
                      <label>Concepto</label>
                      <input
                        type="text"
                        value={fakeConcept}
                        onChange={(e) => setFakeConcept(e.target.value)}
                      />
                    </div>
                  ) : (
                    <div className="form-group">
                      <label>Nro. Factura (opcional)</label>
                      <input
                        type="text"
                        placeholder="Autogenerada si queda vacía"
                        value={fakeInvoice}
                        onChange={(e) => setFakeInvoice(e.target.value)}
                      />
                    </div>
                  )}

                  <div className="form-group full" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <input
                      id="chk-upd-bal"
                      type="checkbox"
                      checked={fakeUpdateBalances}
                      onChange={(e) => setFakeUpdateBalances(e.target.checked)}
                      style={{ width: 'auto' }}
                    />
                    <label htmlFor="chk-upd-bal" style={{ margin: 0, cursor: 'pointer' }}>
                      Descontar saldo del cliente y acreditarlo al comercio automáticamente
                    </label>
                  </div>
                </div>

                <div className="actions-row">
                  <button type="submit" className="btn btn-orange" disabled={busy}>
                    {busy ? 'Registrando...' : 'Registrar Transacción Ficticia'}
                  </button>
                </div>
              </form>
            )}

            {/* TAB API C2P */}
            {activeTab === 'c2p' && (
              <div>
                <div className="form-grid">
                  <div className="form-group">
                    <label>Tipo de transacción</label>
                    <select value={c2pType} onChange={(e) => setC2pType(e.target.value)}>
                      <option value="compra">compra (requiere OTP de SCP)</option>
                      <option value="vuelto">vuelto (P2P del comercio al cliente)</option>
                      <option value="anulacion">anulacion (reversa una compra)</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Cliente de prueba</label>
                    <select value={c2pCustomer} onChange={(e) => setC2pCustomer(e.target.value)}>
                      {simState.customers.map((c) => (
                        <option key={c.customerId} value={c.customerId}>
                          {c.name} ({c.customerId} / {c.phoneNumber}) — {fmtBs(c.accounts[0]?.balance)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Monto (Bs.)</label>
                    <input type="number" step="0.01" value={c2pAmount} onChange={(e) => setC2pAmount(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label>Nro. Factura</label>
                    <input type="text" value={c2pInvoice} onChange={(e) => setC2pInvoice(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label>Clave OTP (8 dígitos — de SCP o 00001111)</label>
                    <input type="text" maxLength={8} value={c2pOtp} onChange={(e) => setC2pOtp(e.target.value)} placeholder="Solicita SCP primero..." />
                  </div>
                  <div className="form-group">
                    <label>Referencia (solo para anulación)</label>
                    <input type="text" value={c2pRef} onChange={(e) => setC2pRef(e.target.value)} placeholder="000010000001" />
                  </div>
                </div>
                <div className="actions-row">
                  <button className="btn btn-secondary" onClick={handleScp} disabled={busy}>1. Solicitar Clave C2P (SCP)</button>
                  <button className="btn" onClick={handleC2p} disabled={busy}>2. Ejecutar Pago C2P</button>
                </div>
              </div>
            )}

            {/* TAB API TARJETAS */}
            {activeTab === 'cards' && (
              <div>
                <div className="form-grid">
                  <div className="form-group full">
                    <label>Tarjeta de prueba</label>
                    <select value={cardNumber} onChange={(e) => setCardNumber(e.target.value)}>
                      {simState.cards.map((c) => (
                        <option key={c.cardNumber} value={c.cardNumber}>
                          {c.label} [{c.cardNumber}]
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Tipo de cuenta (solo TDD)</label>
                    <select value={cardAccountType} onChange={(e) => setCardAccountType(e.target.value)}>
                      <option value="CC">CC (Cuenta Corriente)</option>
                      <option value="CA">CA (Cuenta de Ahorros)</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Monto (Bs.)</label>
                    <input type="number" step="0.01" value={cardAmount} onChange={(e) => setCardAmount(e.target.value)} />
                  </div>
                  <div className="form-group">
                    <label>OTP TDD (de GetAuth o 00001111)</label>
                    <input type="text" maxLength={8} value={cardOtp} onChange={(e) => setCardOtp(e.target.value)} placeholder="Solo para TDD" />
                  </div>
                  <div className="form-group">
                    <label>Nro. Factura</label>
                    <input type="text" value={cardInvoice} onChange={(e) => setCardInvoice(e.target.value)} />
                  </div>
                </div>
                <div className="actions-row">
                  <button className="btn btn-secondary" onClick={handleGetAuth} disabled={busy}>1. Solicitar GetAuth (solo TDD)</button>
                  <button className="btn" onClick={handleCardPay} disabled={busy}>2. Pagar con Tarjeta</button>
                </div>
              </div>
            )}

            {/* TAB API BÚSQUEDAS */}
            {activeTab === 'search' && (
              <div>
                <div className="form-grid">
                  <div className="form-group">
                    <label>Endpoint de búsqueda</label>
                    <select value={searchKind} onChange={(e) => setSearchKind(e.target.value)}>
                      <option value="c2p">search-c2p (/mobile-payment/search)</option>
                      <option value="td">td-search (/payment/search)</option>
                      <option value="transfer">transfer-search (/payment/transfer-search)</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label>Referencia de pago (opcional)</label>
                    <input type="text" value={searchRef} onChange={(e) => setSearchRef(e.target.value)} placeholder="Vacío para traer todas" />
                  </div>
                </div>
                <div className="actions-row">
                  <button className="btn" onClick={handleSearch} disabled={busy}>Ejecutar Búsqueda</button>
                </div>
              </div>
            )}

            <div className="json-grid">
              <div>
                <label>Último Request</label>
                <pre>{outReq}</pre>
              </div>
              <div>
                <label>Último Response</label>
                <pre>{outRes}</pre>
              </div>
            </div>
          </div>

          <div className="card">
            <h2>Últimas Transacciones</h2>
            <div className="tabs">
              <button className={`tab ${histTab === 'hc2p' ? 'active' : ''}`} onClick={() => setHistTab('hc2p')}>C2P ({simState.c2pTransactions.length})</button>
              <button className={`tab ${histTab === 'hcards' ? 'active' : ''}`} onClick={() => setHistTab('hcards')}>Tarjetas ({simState.cardTransactions.length})</button>
              <button className={`tab ${histTab === 'htransfers' ? 'active' : ''}`} onClick={() => setHistTab('htransfers')}>Transferencias ({simState.transfers.length})</button>
            </div>

            {histTab === 'hc2p' && (
              <table>
                <thead><tr><th>Ref.</th><th>Tipo</th><th>Cliente</th><th>Monto</th><th>Fecha</th><th>Estado</th></tr></thead>
                <tbody>
                  {simState.c2pTransactions.map((t) => (
                    <tr key={t.payment_reference}>
                      <td className="mono">{t.payment_reference}</td>
                      <td>{t.trx_type}</td>
                      <td className="mono">{t.destination_id}</td>
                      <td>{fmtBs(t.amount)}</td>
                      <td className="mono">{t.trx_date}</td>
                      <td>
                        {t.annulled ? <span className="badge badge-warn">Anulada</span> : <span className="badge badge-ok">{t.trx_status}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {histTab === 'hcards' && (
              <table>
                <thead><tr><th>Ref.</th><th>Método</th><th>Tarjeta</th><th>Monto</th><th>Factura</th></tr></thead>
                <tbody>
                  {simState.cardTransactions.map((t) => (
                    <tr key={t.payment_reference}>
                      <td className="mono">{t.payment_reference}</td>
                      <td>{String(t.payment_method).toUpperCase()}</td>
                      <td className="mono">{t.card_number_masked}</td>
                      <td>{fmtBs(t.amount)}</td>
                      <td className="mono">{t.invoice_number}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {histTab === 'htransfers' && (
              <table>
                <thead><tr><th>Ref.</th><th>Emisor</th><th>Banco</th><th>Monto</th><th>Fecha</th></tr></thead>
                <tbody>
                  {simState.transfers.map((t) => (
                    <tr key={t.paymentReference}>
                      <td className="mono">{t.paymentReference}</td>
                      <td className="mono">{t.issuerCustomerId}</td>
                      <td>{t.issuerBankId}</td>
                      <td>{fmtBs(t.amount)}</td>
                      <td className="mono">{t.trxDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </section>

        <aside>
          <div className="card">
            <h2>
              <span>Bandeja SMS / Claves OTP</span>
              <span className="badge badge-warn">En vivo</span>
            </h2>
            {!simState.otps.length ? (
              <div className="muted">Sin claves OTP generadas aún. Usa &quot;Solicitar Clave C2P (SCP)&quot; o &quot;GetAuth&quot;.</div>
            ) : (
              simState.otps.slice(0, 8).map((o, idx) => {
                const expired = Date.now() > o.expiresAt;
                return (
                  <div key={o.id || idx} className={`otp-item ${o.used || expired ? 'used' : ''}`}>
                    <div>
                      <div><strong>{String(o.channel).toUpperCase()}</strong> · {o.customerName} ({o.customerId})</div>
                      <div className="muted">{o.createdAt}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div className="otp-code">{o.code}</div>
                      {o.used ? (
                        <span className="badge badge-err">Usada</span>
                      ) : expired ? (
                        <span className="badge badge-err">Expirada</span>
                      ) : (
                        <span className="badge badge-ok">Activa</span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="card">
            <h2>Saldos y Cuentas Simuladas</h2>
            <div style={{ padding: 10, background: '#eef5fc', borderRadius: 6, border: '1px solid #cfe0f5', marginBottom: 12 }}>
              <strong>Comercio:</strong> {simState.merchant.name} ({simState.merchant.rif})<br />
              <span className="muted">
                Tel: {simState.merchant.phoneNumber} · Cuenta: <span className="mono">{simState.merchant.accountNumber}</span>
              </span><br />
              <strong>Saldo: {fmtBs(simState.merchant.balance)}</strong>
            </div>
            <table>
              <thead><tr><th>Cliente</th><th>Teléfono</th><th>Cuentas y Saldo</th></tr></thead>
              <tbody>
                {simState.customers.map((c) => (
                  <tr key={c.customerId}>
                    <td>
                      <strong>{c.name}</strong><br />
                      <span className="mono muted">{c.customerId}</span>
                    </td>
                    <td className="mono">{c.phoneNumber}</td>
                    <td>
                      {c.accounts.map((a) => (
                        <div key={a.accountNumber}>
                          <span className="badge badge-ok">{a.accountType}</span> {fmtBs(a.balance)}
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card">
            <h2>Tarjetas Precargadas</h2>
            <table>
              <thead><tr><th>Tipo</th><th>Número</th><th>Venc / CVV</th><th>Estado / Disp.</th></tr></thead>
              <tbody>
                {simState.cards.map((c) => {
                  let displayBalance = null;
                  if (c.type === 'tdc') {
                    displayBalance = Number(c.availableCredit || 0);
                  } else if (c.type === 'tdd') {
                    const owner = simState.customers.find((u) => u.customerId === c.customerId);
                    const acc =
                      owner?.accounts?.find((a) => a.accountType === (c.accountType || 'CC')) ||
                      owner?.accounts?.[0];
                    if (acc) displayBalance = Number(acc.balance || 0);
                  }
                  return (
                    <tr key={c.cardNumber}>
                      <td><strong>{String(c.type).toUpperCase()}</strong></td>
                      <td className="mono">{c.cardNumber}<br /><span className="muted">{c.customerId}</span></td>
                      <td className="mono">{c.expirationDate} / {c.cvv}</td>
                      <td>
                        <span className={`badge ${c.status === 'active' ? 'badge-ok' : 'badge-err'}`}>{c.status}</span>
                        {displayBalance !== null && (
                          <div className="muted">
                            <strong>{fmtBs(displayBalance)}</strong>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="card">
            <h2>Credenciales (.env para tu app)</h2>
            <div className="cred-box">
              BASE_URL={simConfig.baseUrl}<br />
              MERCHANTID={simConfig.merchantId}<br />
              CLIENTID={simConfig.clientId}<br />
              SECRETKEY={simConfig.secretKey}<br />
              INTEGRATORID={simConfig.integratorId}<br />
              TERMINALID={simConfig.terminalId}<br />
              PHONE_NUMBER={simConfig.phoneNumber}
            </div>
          </div>
        </aside>
      </main>
    </>
  );
}
