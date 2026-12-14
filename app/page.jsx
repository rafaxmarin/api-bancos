'use client';

import { useEffect, useState } from 'react';

export default function SimulatorDashboard() {
  const [simConfig, setSimConfig] = useState(null);
  const [simState, setSimState] = useState(null);
  const [activeTab, setActiveTab] = useState('c2p');
  const [histTab, setHistTab] = useState('hc2p');
  const [outReq, setOutReq] = useState('{}');
  const [outRes, setOutRes] = useState('{}');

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

  async function loadState() {
    const res = await fetch('/sim/state', { cache: 'no-store' });
    const data = await res.json();
    setSimConfig(data.config);
    setSimState(data.state);
  }

  useEffect(() => {
    loadState();
  }, []);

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
    await fetch('/sim/reset', { method: 'POST' });
    await loadState();
  }

  if (!simConfig || !simState) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: '#607080' }}>
        Cargando Simulador Banco Mercantil...
      </div>
    );
  }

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
          <button className="btn btn-outline" onClick={loadState}>Actualizar</button>
          <button className="btn btn-orange" onClick={handleReset}>Resetear Datos</button>
        </div>
      </header>

      <main>
        <section>
          <div className="card">
            <h2>Probador Interactivo (AES-128-ECB automático)</h2>
            <div className="tabs">
              <button className={`tab ${activeTab === 'c2p' ? 'active' : ''}`} onClick={() => setActiveTab('c2p')}>
                Pago Móvil C2P + SCP
              </button>
              <button className={`tab ${activeTab === 'cards' ? 'active' : ''}`} onClick={() => setActiveTab('cards')}>
                Tarjetas (GetAuth / TDD / TDC)
              </button>
              <button className={`tab ${activeTab === 'search' ? 'active' : ''}`} onClick={() => setActiveTab('search')}>
                Búsquedas (C2P / TD / Transf.)
              </button>
            </div>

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
                          {c.name} ({c.customerId} / {c.phoneNumber}) — Bs. {Number(c.accounts[0]?.balance || 0).toFixed(2)}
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
                  <button className="btn btn-secondary" onClick={handleScp}>1. Solicitar Clave C2P (SCP)</button>
                  <button className="btn" onClick={handleC2p}>2. Ejecutar Pago C2P</button>
                </div>
              </div>
            )}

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
                  <button className="btn btn-secondary" onClick={handleGetAuth}>1. Solicitar GetAuth (solo TDD)</button>
                  <button className="btn" onClick={handleCardPay}>2. Pagar con Tarjeta</button>
                </div>
              </div>
            )}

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
                  <button className="btn" onClick={handleSearch}>Ejecutar Búsqueda</button>
                </div>
              </div>
            )}

            <div className="json-grid">
              <div>
                <label>Último Request (cifrado)</label>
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
              <button className={`tab ${histTab === 'hc2p' ? 'active' : ''}`} onClick={() => setHistTab('hc2p')}>C2P</button>
              <button className={`tab ${histTab === 'hcards' ? 'active' : ''}`} onClick={() => setHistTab('hcards')}>Tarjetas</button>
              <button className={`tab ${histTab === 'htransfers' ? 'active' : ''}`} onClick={() => setHistTab('htransfers')}>Transferencias</button>
            </div>

            {histTab === 'hc2p' && (
              <table>
                <thead><tr><th>Ref.</th><th>Tipo</th><th>Cliente</th><th>Monto</th><th>Estado</th></tr></thead>
                <tbody>
                  {simState.c2pTransactions.map((t) => (
                    <tr key={t.payment_reference}>
                      <td className="mono">{t.payment_reference}</td>
                      <td>{t.trx_type}</td>
                      <td className="mono">{t.destination_id}</td>
                      <td>Bs. {Number(t.amount).toFixed(2)}</td>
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
                      <td>Bs. {Number(t.amount).toFixed(2)}</td>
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
                      <td>Bs. {Number(t.amount).toFixed(2)}</td>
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
              <strong>Saldo: Bs. {Number(simState.merchant.balance).toFixed(2)}</strong>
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
                          <span className="badge badge-ok">{a.accountType}</span> Bs. {Number(a.balance).toFixed(2)}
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
                {simState.cards.map((c) => (
                  <tr key={c.cardNumber}>
                    <td><strong>{String(c.type).toUpperCase()}</strong></td>
                    <td className="mono">{c.cardNumber}<br /><span className="muted">{c.customerId}</span></td>
                    <td className="mono">{c.expirationDate} / {c.cvv}</td>
                    <td>
                      <span className={`badge ${c.status === 'active' ? 'badge-ok' : 'badge-err'}`}>{c.status}</span>
                      {c.type === 'tdc' && <div className="muted">Bs. {Number(c.availableCredit).toFixed(2)}</div>}
                    </td>
                  </tr>
                ))}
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
