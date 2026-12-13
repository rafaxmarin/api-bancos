let simConfig = null;
let simState = null;

async function apiEncrypt(text) {
  const res = await fetch('/sim/encrypt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  const data = await res.json();
  return data.encrypted;
}

async function callMercantil(path, body) {
  document.getElementById('out-req').textContent = JSON.stringify(body, null, 2);
  const res = await fetch(`/mercantil-banco/sandbox/v1${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-IBM-Client-ID': simConfig.clientId,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  document.getElementById('out-res').textContent = JSON.stringify(data, null, 2);
  await loadState();
  return data;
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
        browserAgent: navigator.userAgent.slice(0, 40),
        mobile: { manufacturer: 'Simulator' },
      },
    };
  }
  return {
    client_identify: {
      ipaddress: '127.0.0.1',
      browser_agent: navigator.userAgent.slice(0, 40),
      mobile: { manufacturer: 'Simulator' },
    },
  };
}

async function loadState() {
  const res = await fetch('/sim/state');
  const data = await res.json();
  simConfig = data.config;
  simState = data.state;
  renderAll();
}

function renderAll() {
  document.getElementById('header-url').textContent =
    `Base URL: ${simConfig.baseUrl}  |  Almacenamiento: ${simConfig.storageMode.toUpperCase()}`;

  // Credenciales
  document.getElementById('cred-box').innerHTML = [
    `BASE_URL=${simConfig.baseUrl}`,
    `MERCHANTID=${simConfig.merchantId}`,
    `CLIENTID=${simConfig.clientId}`,
    `SECRETKEY=${simConfig.secretKey}`,
    `INTEGRATORID=${simConfig.integratorId}`,
    `TERMINALID=${simConfig.terminalId}`,
    `PHONE_NUMBER=${simConfig.phoneNumber}`,
  ].join('<br/>');

  // Selects
  const custSelect = document.getElementById('c2p-customer');
  const prevCust = custSelect.value;
  custSelect.innerHTML = simState.customers
    .map(
      (c) =>
        `<option value="${c.customerId}">${c.name} (${c.customerId} / ${c.phoneNumber}) — Bs. ${c.accounts[0].balance.toFixed(2)}</option>`
    )
    .join('');
  if (prevCust) custSelect.value = prevCust;

  const cardSelect = document.getElementById('card-select');
  const prevCard = cardSelect.value;
  cardSelect.innerHTML = simState.cards
    .map((c) => `<option value="${c.cardNumber}">${c.label} [${c.cardNumber}]</option>`)
    .join('');
  if (prevCard) cardSelect.value = prevCard;

  // Bandeja OTP
  const otpBox = document.getElementById('otp-list');
  if (!simState.otps.length) {
    otpBox.innerHTML =
      '<div class="muted">Sin claves OTP generadas aún. Usa "Solicitar Clave C2P (SCP)" o "GetAuth".</div>';
  } else {
    otpBox.innerHTML = simState.otps
      .slice(0, 8)
      .map((o) => {
        const expired = Date.now() > o.expiresAt;
        const status = o.used
          ? '<span class="badge badge-err">Usada</span>'
          : expired
            ? '<span class="badge badge-err">Expirada</span>'
            : '<span class="badge badge-ok">Activa</span>';
        return `
          <div class="otp-item ${o.used || expired ? 'used' : ''}">
            <div>
              <div><strong>${o.channel.toUpperCase()}</strong> · ${o.customerName} (${o.customerId})</div>
              <div class="muted">${o.createdAt}</div>
            </div>
            <div style="text-align:right">
              <div class="otp-code">${o.code}</div>
              ${status}
            </div>
          </div>`;
      })
      .join('');
  }

  // Comercio y clientes
  const m = simState.merchant;
  document.getElementById('merchant-box').innerHTML = `
    <div style="padding:10px;background:#eef5fc;border-radius:6px;border:1px solid #cfe0f5;">
      <strong>Comercio:</strong> ${m.name} (${m.rif})<br/>
      <span class="muted">Tel: ${m.phoneNumber} · Cuenta: <span class="mono">${m.accountNumber}</span></span><br/>
      <strong>Saldo: Bs. ${Number(m.balance).toFixed(2)}</strong>
    </div>`;

  document.getElementById('customers-box').innerHTML = `
    <table>
      <thead><tr><th>Cliente</th><th>Teléfono</th><th>Cuentas y Saldo</th></tr></thead>
      <tbody>
        ${simState.customers
          .map(
            (c) => `
          <tr>
            <td><strong>${c.name}</strong><br/><span class="mono muted">${c.customerId}</span></td>
            <td class="mono">${c.phoneNumber}</td>
            <td>${c.accounts.map((a) => `<div><span class="badge badge-ok">${a.accountType}</span> Bs. ${a.balance.toFixed(2)}</div>`).join('')}</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>`;

  // Tarjetas
  document.getElementById('cards-box').innerHTML = `
    <table>
      <thead><tr><th>Tipo</th><th>Número</th><th>Venc / CVV</th><th>Estado / Disp.</th></tr></thead>
      <tbody>
        ${simState.cards
          .map(
            (c) => `
          <tr>
            <td><strong>${c.type.toUpperCase()}</strong></td>
            <td class="mono">${c.cardNumber}<br/><span class="muted">${c.customerId}</span></td>
            <td class="mono">${c.expirationDate} / ${c.cvv}</td>
            <td>
              <span class="badge ${c.status === 'active' ? 'badge-ok' : 'badge-err'}">${c.status}</span>
              ${c.type === 'tdc' ? `<div class="muted">Bs. ${c.availableCredit.toFixed(2)}</div>` : ''}
            </td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>`;

  // Historiales
  document.getElementById('hist-hc2p').innerHTML = `
    <table>
      <thead><tr><th>Ref.</th><th>Tipo</th><th>Cliente</th><th>Monto</th><th>Estado</th></tr></thead>
      <tbody>
        ${simState.c2pTransactions
          .map(
            (t) => `
          <tr>
            <td class="mono">${t.payment_reference}</td>
            <td>${t.trx_type}</td>
            <td class="mono">${t.destination_id}</td>
            <td>Bs. ${Number(t.amount).toFixed(2)}</td>
            <td>${t.annulled ? '<span class="badge badge-warn">Anulada</span>' : '<span class="badge badge-ok">' + t.trx_status + '</span>'}</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>`;

  document.getElementById('hist-hcards').innerHTML = `
    <table>
      <thead><tr><th>Ref.</th><th>Método</th><th>Tarjeta</th><th>Monto</th><th>Factura</th></tr></thead>
      <tbody>
        ${simState.cardTransactions
          .map(
            (t) => `
          <tr>
            <td class="mono">${t.payment_reference}</td>
            <td>${t.payment_method.toUpperCase()}</td>
            <td class="mono">${t.card_number_masked}</td>
            <td>Bs. ${Number(t.amount).toFixed(2)}</td>
            <td class="mono">${t.invoice_number}</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>`;

  document.getElementById('hist-htransfers').innerHTML = `
    <table>
      <thead><tr><th>Ref.</th><th>Emisor</th><th>Banco</th><th>Monto</th><th>Fecha</th></tr></thead>
      <tbody>
        ${simState.transfers
          .map(
            (t) => `
          <tr>
            <td class="mono">${t.paymentReference}</td>
            <td class="mono">${t.issuerCustomerId}</td>
            <td>${t.issuerBankId}</td>
            <td>Bs. ${Number(t.amount).toFixed(2)}</td>
            <td class="mono">${t.trxDate}</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>`;
}

// Tabs principales
document.querySelectorAll('.tab[data-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab[data-tab]').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

// Tabs historial
document.querySelectorAll('.tab[data-htab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab[data-htab]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    ['hc2p', 'hcards', 'htransfers'].forEach((id) => {
      document.getElementById(`hist-${id}`).style.display = id === btn.dataset.htab ? 'block' : 'none';
    });
  });
});

// 1. Solicitar SCP
document.getElementById('btn-scp').addEventListener('click', async () => {
  const customerId = document.getElementById('c2p-customer').value;
  const cust = simState.customers.find((c) => c.customerId === customerId);
  const body = {
    ...merchantIdentify(),
    ...clientIdentify(),
    transaction_scpInfo: {
      destination_id: await apiEncrypt(cust.customerId),
      destination_mobile_number: await apiEncrypt(cust.phoneNumber),
    },
  };
  const res = await callMercantil('/mobile-payment/scp', body);
  if (res.simulator_hint && res.simulator_hint.otp_code) {
    document.getElementById('c2p-otp').value = res.simulator_hint.otp_code;
  }
});

// 2. Ejecutar C2P
document.getElementById('btn-c2p').addEventListener('click', async () => {
  const trxType = document.getElementById('c2p-type').value;
  const customerId = document.getElementById('c2p-customer').value;
  const cust = simState.customers.find((c) => c.customerId === customerId);
  const amount = Number(document.getElementById('c2p-amount').value);
  const invoiceNumber = document.getElementById('c2p-invoice').value;
  const otp = document.getElementById('c2p-otp').value;
  const ref = document.getElementById('c2p-ref').value;

  const body = {
    ...merchantIdentify(),
    ...clientIdentify(),
    transaction_c2p: {
      amount,
      currency: 'ves',
      destination_bank_id: 105,
      destination_id: await apiEncrypt(cust.customerId),
      destination_mobile_number: await apiEncrypt(cust.phoneNumber),
      origin_mobile_number: await apiEncrypt(simConfig.phoneNumber),
      payment_reference: trxType === 'anulacion' ? ref : '',
      trx_type: trxType,
      payment_method: trxType === 'vuelto' ? 'p2p' : 'c2p',
      invoice_number: invoiceNumber,
      twofactor_auth: trxType === 'compra' ? await apiEncrypt(otp) : '',
    },
  };
  const res = await callMercantil('/payment/c2p', body);
  if (res.transaction_c2p_response && res.transaction_c2p_response.payment_reference) {
    document.getElementById('c2p-ref').value = res.transaction_c2p_response.payment_reference;
  }
});

// 3. GetAuth TDD
document.getElementById('btn-getauth').addEventListener('click', async () => {
  const cardNumber = document.getElementById('card-select').value;
  const card = simState.cards.find((c) => c.cardNumber === cardNumber);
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
  if (res.simulator_hint && res.simulator_hint.otp_code) {
    document.getElementById('card-otp').value = res.simulator_hint.otp_code;
  }
});

// 4. Pago Tarjeta (TDD / TDC)
document.getElementById('btn-card-pay').addEventListener('click', async () => {
  const cardNumber = document.getElementById('card-select').value;
  const card = simState.cards.find((c) => c.cardNumber === cardNumber);
  const amount = Number(document.getElementById('card-amount').value);
  const invoiceNumber = document.getElementById('card-invoice').value;
  const accountType = document.getElementById('card-account-type').value;
  const otp = document.getElementById('card-otp').value;

  const trx = {
    trx_type: 'compra',
    payment_method: card.type,
    customer_id: card.customerId,
    card_number: card.cardNumber,
    expiration_date: card.expirationDate,
    cvv: await apiEncrypt(card.cvv),
    currency: 'ves',
    amount,
    invoice_number: invoiceNumber,
  };
  if (card.type === 'tdd') {
    trx.account_type = accountType;
    trx.twofactor_auth = await apiEncrypt(otp);
  }

  const body = {
    ...merchantIdentify(),
    ...clientIdentify(),
    transaction: trx,
  };
  await callMercantil('/payment/pay', body);
});

// 5. Búsquedas
document.getElementById('btn-search').addEventListener('click', async () => {
  const kind = document.getElementById('search-kind').value;
  const ref = document.getElementById('search-ref').value.trim();

  if (kind === 'c2p') {
    await callMercantil('/mobile-payment/search', {
      ...merchantIdentify(),
      ...clientIdentify(),
      search_by: {
        currency: 'ves',
        payment_reference: ref,
      },
    });
  } else if (kind === 'td') {
    await callMercantil('/payment/search', {
      ...merchantIdentify(),
      ...clientIdentify(),
      search_by: {
        search_criteria: ref ? 'unique' : 'all',
        payment_reference: ref,
      },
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
});

document.getElementById('btn-refresh').addEventListener('click', loadState);
document.getElementById('btn-reset').addEventListener('click', async () => {
  await fetch('/sim/reset', { method: 'POST' });
  await loadState();
});

loadState();
