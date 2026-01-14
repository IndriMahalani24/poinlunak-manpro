// POS (Point of Sales) page for Kasir — client component

"use client";

import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

interface Product {
  id: number;
  name: string;
  price: number;
  category: 'ayam' | 'pendamping' | 'minuman';
}

interface UserBrief {
  id: number;
  name: string;
  email: string;
  points: number;
}

const SAMPLE_PRODUCTS: Product[] = [
  // Ayam
  { id: 1, name: 'Ayam Paha', price: 15000, category: 'ayam' },
  { id: 2, name: 'Ayam Dada', price: 15000, category: 'ayam' },
  { id: 3, name: 'Ayam Sayap', price: 12000, category: 'ayam' },

  // Pendamping
  { id: 4, name: 'Nasi', price: 5000, category: 'pendamping' },
  { id: 5, name: 'Tahu', price: 2000, category: 'pendamping' },
  { id: 6, name: 'Tempe', price: 2000, category: 'pendamping' },

  // Minuman
  { id: 7, name: 'Air Mineral', price: 5000, category: 'minuman' },
  { id: 8, name: 'Es Teh Tawar', price: 3000, category: 'minuman' },
  { id: 9, name: 'Es Teh Manis', price: 5000, category: 'minuman' },
  { id: 10, name: 'Teh Tawar Hangat', price: 3000, category: 'minuman' },
  { id: 11, name: 'Teh Manis Hangat', price: 5000, category: 'minuman' },
  { id: 12, name: 'Es Kelapa', price: 7000, category: 'minuman' },
  { id: 13, name: 'Es Jeruk', price: 7000, category: 'minuman' },
  { id: 14, name: 'Es Goyobod', price: 12000, category: 'minuman' },
  { id: 15, name: 'Lemon Tea', price: 7000, category: 'minuman' },
];

export default function KasirDashboardPage() {
  const router = useRouter();
  const [products] = useState<Product[]>(SAMPLE_PRODUCTS);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [payment, setPayment] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'qris' | 'card'>('cash');
  const [processing, setProcessing] = useState(false);

  const [customerEmail, setCustomerEmail] = useState('');
  const [customer, setCustomer] = useState<UserBrief | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  const [viewMode, setViewMode] = useState<'pos' | 'redeem'>('pos');

  const [pointsRatio, setPointsRatio] = useState<{ amount: number; points: number } | null>(null);

  const [receipt, setReceipt] = useState<any>(null);
  const receiptRef = useRef<HTMLDivElement | null>(null);

  const addToCart = (id: number) => {
    setCart((c) => ({ ...c, [id]: (c[id] || 0) + 1 }));
  };

  const removeFromCart = (id: number) => {
    setCart((c) => {
      const next = { ...c };
      if (!next[id]) return next;
      next[id] = next[id] - 1;
      if (next[id] <= 0) delete next[id];
      return next;
    });
  };

  const cartItems = Object.entries(cart).map(([id, qty]) => {
    const prod = products.find((p) => p.id === Number(id))!;
    return { ...prod, qty };
  });

  const subtotal = cartItems.reduce((s, it) => s + it.price * it.qty, 0);

  const lookupCustomer = async () => {
    if (!customerEmail) return alert('Masukkan email member');
    setLookupLoading(true);
    try {
      const res = await fetch('/api/users/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: customerEmail }),
      });
      const data = await res.json();
      if (data.success) {
        setCustomer(data.data);
      } else {
        alert(data.error || 'User tidak ditemukan');
        setCustomer(null);
      }
    } catch (err) {
      console.error(err);
      alert('Terjadi kesalahan saat lookup');
      setCustomer(null);
    } finally {
      setLookupLoading(false);
    }
  };

  // viewMode: 'pos' (default) or 'redeem' (redeem voucher for a member)

  useEffect(() => {
    try {
      const stored = localStorage.getItem('pointsRatio');
      if (stored) {
        const parsed = JSON.parse(stored);
        setPointsRatio({ amount: parsed.amount || 1000, points: parsed.points || 1 });
      } else {
        setPointsRatio({ amount: 1000, points: 1 });
      }
    } catch (err) {
      setPointsRatio({ amount: 1000, points: 1 });
    }
  }, []);

  const potentialPoints = (() => {
    if (!pointsRatio) return 0;
    return Math.floor(subtotal / pointsRatio.amount) * pointsRatio.points;
  })();

  const handleCheckout = async () => {
    if (subtotal === 0) return alert('Keranjang kosong');

    // Payment validation depends on payment method
    if (paymentMethod === 'cash') {
      const paid = Number(payment.replace(/[^0-9.-]+/g, '')) || 0;
      if (paid < subtotal) return alert('Pembayaran kurang');
    } else if (paymentMethod === 'qris' || paymentMethod === 'card') {
      // QRIS and card don't need validation here (separate payment machine)
    }

    setProcessing(true);
    try {
      // Only send points if customer is selected (member)
      const pointsToSend = customer ? potentialPoints : 0;

      const response = await fetch('/api/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          users_id: customer?.id || null,
          total_item: cartItems.reduce((s, i) => s + i.qty, 0),
          total_transaction: subtotal,
          items: JSON.stringify(cartItems.map((i) => ({ id: i.id, name: i.name, qty: i.qty, price: i.price })) ),
          points_gained: pointsToSend,
        }),
      });

      const data = await response.json();
      if (data?.success) {
        const paid = paymentMethod === 'cash' ? Number(payment.replace(/[^0-9.-]+/g, '')) || 0 : subtotal;
        const change = paymentMethod === 'cash' ? paid - subtotal : 0;
        const receiptData = {
          id: data.data.transaction.id,
          created_at: data.data.transaction.created_at,
          cashier: 'Anda',
          customer: customer,
          paymentMethod,
          items: cartItems,
          subtotal,
          paid,
          change,
          pointsGained: data.data.pointsGained,
          newTotalPoints: data.data.newTotalPoints,
        };
        setReceipt(receiptData);
        setCart({});
        setPayment('');
        // clear redeem inputs if any
        setRedeemCode('');
        setRedeemResult(null);
      } else {
        alert(data?.error || 'Gagal melakukan transaksi');
      }
    } catch (err) {
      console.error(err);
      const errorMessage = err instanceof Error ? err.message : String(err);
      alert(`Terjadi kesalahan saat checkout: ${errorMessage}`);
    } finally {
      setProcessing(false);
    }
  };

  const printReceipt = () => {
    if (!receiptRef.current) return;
    // Open new window and write receipt HTML then call print
    const printWindow = window.open('', '_blank', 'width=600,height=800');
    if (!printWindow) return alert('Browser blocked popup');

    const html = `
      <html>
        <head>
          <title>Struk - ${receipt?.id ?? ''}</title>
          <style>
            body{font-family: Arial, Helvetica, sans-serif;padding:20px;color:#111}
            .header{text-align:center;margin-bottom:12px}
            .items{width:100%;border-collapse:collapse}
            .items td{padding:6px 0}
            .totals{margin-top:12px}
          </style>
        </head>
        <body>
          ${receiptRef.current.innerHTML}
        </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    // Give the window a moment to render
    setTimeout(() => {
      printWindow.print();
      // Optional: close after print
      // printWindow.close();
    }, 500);
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch (err) {
      // ignore errors, still redirect
      console.error('logout error', err);
    }
    router.push('/login');
  };

  // --- Redeem voucher for a member ---
  const [redeemCode, setRedeemCode] = useState('');
  const [redeemLoading, setRedeemLoading] = useState(false);
  const [redeemResult, setRedeemResult] = useState<any>(null);

  const findRewardByCode = async (code: string, userId: number) => {
    try {
      const res = await fetch(`/api/admin/rewards/lookup-code?code=${encodeURIComponent(code)}`);
      return await res.json();
    } catch (err) {
      console.error(err);
      return { success: false, error: 'Gagal mencari voucher' };
    }
  };

  const applyRedeem = async (rewardId: number) => {
    try {
      const res = await fetch('/api/admin/rewards/use-by-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reward_id: rewardId }),
      });
      return await res.json();
    } catch (err) {
      console.error(err);
      return { success: false, error: 'Gagal menerapkan voucher' };
    }
  };

  const handleRedeemFlow = async () => {
    if (!redeemCode) return alert('Masukkan kode voucher');
    setRedeemLoading(true);
    setRedeemResult(null);
    try {
      const find = await findRewardByCode(redeemCode.trim().toUpperCase(), 0); // userId not needed for lookup-code
      if (!find.success || !find.data) {
        alert(find.error || 'Voucher tidak ditemukan');
        setRedeemLoading(false);
        return;
      }

      // Show description briefly (UI will render below), then immediately apply
      setRedeemResult({ found: find.data });

      // Immediately mark as used (no extra confirmation)
      const apply = await applyRedeem(find.data.id);
      if (apply.success) {
        setRedeemResult((r: any) => ({ ...r, applied: apply.data }));
        alert('Voucher berhasil digunakan');
        setRedeemCode('');
      } else {
        alert(apply.error || 'Gagal menggunakan voucher');
      }
    } catch (err) {
      console.error(err);
      alert('Terjadi kesalahan saat redeem');
    } finally {
      setRedeemLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <main className="max-w-7xl mx-auto p-6 space-y-6">
        <Card className="bg-gradient-to-r from-[#DDBA72] to-[#c9a860]">
          <CardContent className="pt-6 pb-4">
            <div className="flex items-center justify-between">
              <div className="text-[#6B3E1D]">
                <h1 className="text-3xl font-bold mb-1">Kasir Dashboard</h1>
                <p className="text-sm opacity-80">Point-Of-Sales untuk kasir</p>
              </div>
              <div className="text-right">
                <div className="text-sm text-[#6B3E1D]">Subtotal Keranjang</div>
                <div className="text-2xl font-bold text-[#6B3E1D]">Rp {subtotal.toLocaleString()}</div>
                <div className="mt-3 flex gap-2 justify-end">
                  <Button 
                    onClick={() => setViewMode('pos')} 
                    className={viewMode === 'pos' ? 'bg-[#6B3E1D] text-white' : 'bg-white border-[#6B3E1D] text-[#6B3E1D]'}
                  >
                    POS
                  </Button>
                  <Button 
                    onClick={() => setViewMode('redeem')} 
                    className={viewMode === 'redeem' ? 'bg-[#6B3E1D] text-white' : 'bg-white border-[#6B3E1D] text-[#6B3E1D]'}
                  >
                    Redeem Voucher
                  </Button>
                  <Button onClick={handleLogout} variant="outline" className="bg-white">
                    Logout
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
        {viewMode === 'pos' && (
          <div className="grid grid-cols-12 gap-6">
        <section className="col-span-7">
          <Card>
            <CardHeader>
              <CardTitle>Produk</CardTitle>
            </CardHeader>
            <CardContent>
              {/* Sections: Ayam, Pendamping, Minuman */}
              <div className="space-y-6">
                {[
                  { key: 'ayam', title: 'Ayam' },
                  { key: 'pendamping', title: 'Pendamping' },
                  { key: 'minuman', title: 'Minuman' },
                ].map((sec) => {
                  const items = products.filter((p) => p.category === sec.key);
                  return (
                    <div key={sec.key}>
                      <div className="mb-2 font-semibold">{sec.title}</div>
                      <div className="grid grid-cols-2 gap-4">
                        {items.map((p) => (
                          <div key={p.id} className="p-3 border rounded-md bg-white flex items-center justify-between">
                            <div>
                              <div className="font-semibold">{p.name}</div>
                              <div className="text-sm text-gray-600">Rp {p.price.toLocaleString()}</div>
                            </div>
                            <div>
                              <Button onClick={() => addToCart(p.id)} className="bg-white border-[#6B3E1D] text-[#6B3E1D]">
                                Tambah
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </section>

        <aside className="col-span-5">
          <Card>
            <CardHeader>
              <CardTitle>Keranjang & Customer</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="mb-3">
                <label className="block text-sm text-gray-700 mb-1">Email Member (lookup)</label>
                <div className="flex gap-2">
                  <Input value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} placeholder="email member" />
                  <Button onClick={lookupCustomer} disabled={lookupLoading} className="ml-2">{lookupLoading ? '...' : 'Cari'}</Button>
                </div>
                {customer && (
                  <div className="mt-2 text-sm text-gray-700">
                    Ditemukan: <strong>{customer.name}</strong> — Poin: {customer.points}
                    <div>Poin yang akan didapat: <strong>{potentialPoints}</strong></div>
                  </div>
                )}
              </div>

              {cartItems.length === 0 ? (
                <div className="w-full py-12 flex flex-col items-center justify-center bg-white rounded-md border border-dashed border-gray-200">
                  <div className="text-6xl mb-4">🛒</div>
                  <div className="text-lg font-semibold text-gray-800">Keranjang kosong</div>
                  <div className="text-sm text-gray-500 mt-2">Tambahkan produk dari daftar untuk memulai transaksi</div>
                  <div className="mt-4">
                    <Button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="bg-white border-[#6B3E1D] text-[#6B3E1D]">Lihat Produk</Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {cartItems.map((it) => (
                    <div key={it.id} className="flex items-center justify-between bg-white p-2 rounded">
                      <div>
                        <div className="font-medium">{it.name}</div>
                        <div className="text-sm text-gray-600">{it.qty} x Rp {it.price.toLocaleString()}</div>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => removeFromCart(it.id)}>–</Button>
                        <Button size="sm" onClick={() => addToCart(it.id)}>+</Button>
                      </div>
                    </div>
                  ))}

                  <div className="pt-2 border-t">
                    <div className="flex items-center justify-between"><div className="text-sm text-gray-700">Subtotal</div><div className="font-semibold">Rp {subtotal.toLocaleString()}</div></div>

                    <div className="mt-4">
                      <label className="block text-sm text-gray-700 mb-2">Jenis Pembayaran</label>
                      <div className="flex gap-4">
                        <label className="flex items-center gap-2">
                          <input type="radio" value="cash" checked={paymentMethod === 'cash'} onChange={(e) => setPaymentMethod(e.target.value as any)} />
                          <span className="text-sm">Tunai</span>
                        </label>
                        <label className="flex items-center gap-2">
                          <input type="radio" value="qris" checked={paymentMethod === 'qris'} onChange={(e) => setPaymentMethod(e.target.value as any)} />
                          <span className="text-sm">QRIS</span>
                        </label>
                        <label className="flex items-center gap-2">
                          <input type="radio" value="card" checked={paymentMethod === 'card'} onChange={(e) => setPaymentMethod(e.target.value as any)} />
                          <span className="text-sm">Kredit/Debit</span>
                        </label>
                      </div>
                    </div>

                    {paymentMethod === 'cash' && (
                      <div className="mt-3">
                        <label className="block text-sm text-gray-700 mb-1">Pembayaran (tunai)</label>
                        <Input value={payment} onChange={(e) => setPayment(e.target.value)} placeholder="Masukkan jumlah pembayaran" />
                      </div>
                    )}

                    {(paymentMethod === 'qris' || paymentMethod === 'card') && (
                      <div className="mt-3 p-2 bg-yellow-50 border border-yellow-200 rounded text-xs text-yellow-800">
                        Transaksi akan diproses di mesin pembayaran terpisah. Silakan lanjutkan pembayaran.
                      </div>
                    )}
                  </div>

                    <div className="mt-4 flex gap-2">
                      <Button onClick={handleCheckout} disabled={processing} className="flex-1 bg-white border-[#6B3E1D] text-[#6B3E1D]">
                        {processing ? 'Memproses...' : `Checkout (Rp ${subtotal.toLocaleString()})`}
                      </Button>
                      <Button variant="outline" onClick={() => { setCart({}); setPayment(''); setRedeemCode(''); setRedeemResult(null); }} className="flex-1">
                        Batal
                      </Button>
                    </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Receipt preview */}
          {receipt && (
            <Card className="mt-4">
              <CardHeader>
                <CardTitle>Struk</CardTitle>
              </CardHeader>
              <CardContent>
                <div ref={receiptRef} className="text-sm text-black">
                  <div className="text-center header">
                    <div className="font-bold text-lg">Poin Lunak</div>
                    <div className="text-xs">Struk Transaksi</div>
                    <div className="text-xs">ID: {receipt.id}</div>
                    <div className="text-xs">{new Date(receipt.created_at).toLocaleString()}</div>
                  </div>

                  <div className="mt-2">
                    <div>Kasir: {receipt.cashier}</div>
                    <div>Pembeli: {receipt.customer ? `${receipt.customer.name} (${receipt.customer.email})` : 'Pembeli Umum'}</div>
                    <div>Metode: {receipt.paymentMethod === 'cash' ? 'Tunai' : receipt.paymentMethod === 'qris' ? 'QRIS' : 'Kredit/Debit'}</div>
                  </div>

                  <table className="items w-full mt-2">
                    <tbody>
                      {receipt.items.map((it: any) => (
                        <tr key={it.id}>
                          <td>{it.name} x{it.qty}</td>
                          <td style={{ textAlign: 'right' }}>Rp {(it.price * it.qty).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="totals mt-3">
                    <div className="flex justify-between"><div>Subtotal</div><div>Rp {receipt.subtotal.toLocaleString()}</div></div>
                    <div className="flex justify-between font-semibold"><div>Total</div><div>Rp {receipt.subtotal.toLocaleString()}</div></div>
                    <div className="flex justify-between"><div>Dibayar</div><div>Rp {receipt.paid.toLocaleString()}</div></div>
                    <div className="flex justify-between"><div>Kembali</div><div>Rp {receipt.change.toLocaleString()}</div></div>
                    <div className="flex justify-between mt-2"><div>Poin didapat</div><div>{receipt.pointsGained}</div></div>
                    <div className="flex justify-between"><div>Poin baru</div><div>{receipt.newTotalPoints}</div></div>
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <Button onClick={printReceipt} className="flex-1 bg-white border-[#6B3E1D] text-[#6B3E1D]">Download PDF / Print</Button>
                  <Button variant="outline" onClick={() => setReceipt(null)} className="flex-1">Tutup</Button>
                </div>
              </CardContent>
            </Card>
          )}
        </aside>
          </div>
        )}

        {viewMode === 'redeem' && (
          <div className="max-w-2xl mx-auto">
            <Card>
              <CardHeader>
                <CardTitle>Redeem Kode Voucher</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm text-gray-700 mb-2">Kode Voucher</label>
                    <div className="flex gap-2">
                      <Input value={redeemCode} onChange={(e) => setRedeemCode(e.target.value)} placeholder="Masukkan kode voucher" />
                      <Button onClick={handleRedeemFlow} disabled={redeemLoading}>{redeemLoading ? '...' : 'Cari'}</Button>
                    </div>
                  </div>

                  {redeemResult && redeemResult.found && (
                    <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded">
                      <div className="text-sm font-semibold text-blue-900">Informasi Voucher</div>
                      <div className="text-sm text-blue-800 mt-2">
                        <div><strong>Pemilik:</strong> {redeemResult.found.user?.name} ({redeemResult.found.user?.email})</div>
                        <div className="mt-1"><strong>Deskripsi:</strong> {redeemResult.found.reward_item?.description || 'Voucher'}</div>
                        <div className="text-xs text-blue-700 mt-2">
                          Kode: {redeemResult.found.code} | Status: {redeemResult.found.status}
                        </div>
                      </div>
                      {redeemResult.applied && (
                        <div className="text-sm text-green-700 mt-2 font-semibold">✓ Voucher berhasil digunakan</div>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}
