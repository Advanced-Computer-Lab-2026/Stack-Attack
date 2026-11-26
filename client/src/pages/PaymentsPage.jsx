// PaymentsPage.jsx — wallet balance and transaction history (Req 89)
// Owner: Member 7 — Requests, Payments & Graduation

import { useEffect, useState } from 'react';

import Table from '../components/Table';
import { getErrorMessage } from '../services/api';
import { getMyWallet } from '../services/paymentApi';
import BackLink from '../components/BackLink';

const formatEgp = (amount) => `${Number(amount ?? 0).toLocaleString()} EGP`;

export default function PaymentsPage() {
  const [wallet, setWallet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    getMyWallet()
      .then((result) => {
        if (!cancelled) setWallet(result);
      })
      .catch((err) => {
        if (!cancelled) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const columns = [
    {
      key: 'createdAt',
      header: 'Date',
      render: (row) => (row.createdAt ? new Date(row.createdAt).toLocaleDateString() : '—'),
    },
    { key: 'description', header: 'Description' },
    {
      key: 'type',
      header: 'Type',
      render: (row) => (
        <span className={`badge ${row.type === 'credit' ? 'badge-success' : 'badge-danger'}`}>
          {row.type}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      render: (row) => `${row.type === 'credit' ? '+' : '−'}${formatEgp(row.amount)}`,
    },
    {
      key: 'relatedModel',
      header: 'Related request',
      render: (row) =>
        row.relatedModel === 'Payment'
          ? 'Payment'
          : row.relatedModel === 'ExtraHoursRequest'
            ? 'Extra hours request'
            : '—',
    },
    { key: 'balanceAfter', header: 'Balance after', render: (row) => formatEgp(row.balanceAfter) },
  ];

  return (
    <>
      <BackLink to="/my-schedule">Back to my schedule</BackLink>
      <div className="page-header">
        <div>
          <h1>Wallet</h1>
          <p className="subtitle">Your current balance and transaction history.</p>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <p className="muted">Current balance</p>
        <h2>{loading ? 'Loading…' : wallet ? formatEgp(wallet.balance) : '—'}</h2>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>Transactions</h2>
        </div>
        <Table
          columns={columns}
          rows={wallet?.items ?? []}
          loading={loading}
          emptyMessage="No transactions yet"
        />
      </div>
    </>
  );
}
