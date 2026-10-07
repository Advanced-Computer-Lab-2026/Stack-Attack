// PaymentsPage.jsx — wallet balance and transaction history (Req 89)
// Owner: Member 7 — Requests, Payments & Graduation

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../components/Button';
import Table from '../components/Table';
import { getErrorMessage } from '../services/api';
import { getMyWallet } from '../services/paymentApi';

const formatEgp = (amount) => `${Number(amount ?? 0).toLocaleString()} EGP`;

export default function PaymentsPage() {
  const navigate = useNavigate();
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
      <div className="page-header">
        <div>
          <h1>Wallet</h1>
          <p className="subtitle">Your current balance and transaction history.</p>
        </div>
        <div className="actions">
          <Button variant="secondary" onClick={() => navigate('/my-schedule')}>
            Back to my schedule
          </Button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <p className="muted">Current balance</p>
        <h2>{loading ? 'Loading…' : wallet ? formatEgp(wallet.balance) : '—'}</h2>
      </div>

      <div className="card">
        <h2>Transactions</h2>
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
