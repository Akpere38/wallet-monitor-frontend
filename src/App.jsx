import React, { useState, useEffect } from 'react';
import { Activity, TrendingUp, AlertCircle, Zap, DollarSign, Clock, User, LogOut, Plus, X, Mail, Lock, Loader } from 'lucide-react';
import { useAuth } from './contexts/AuthContext';
import AddWalletModal from './components/AddWalletModal';

const WhaleMonitor = () => {
  const [transactions, setTransactions] = useState([]);
  const [stats, setStats] = useState({
    totalVolume: 0,
    avgGasPrice: 0,
    largeTransactions: 0,
    activeWhales: 0
  });
  const [gasHistory, setGasHistory] = useState([]);
  const [whaleWallets, setWhaleWallets] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showAddWalletModal, setShowAddWalletModal] = useState(false);
  
  // Auth form states
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const { user, logout, isAuthenticated, token, login, signup } = useAuth();
  const API_BASE_URL = 'https://wallet-monitor-backend-production.up.railway.app/api';

  // Helper to get authenticated headers
  const getHeaders = () => {
    if (token) {
      return {
        'Authorization': `Bearer ${token}`
      };
    }
    return {};
  };

  // Fetch stats (public or user-specific)
  const fetchStats = async () => {
    try {
      const endpoint = isAuthenticated ? '/user/stats' : '/stats';
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        headers: getHeaders()
      });
      
      if (!response.ok) throw new Error('Failed to fetch stats');
      const data = await response.json();
      setStats(data);
      setIsConnected(true);
      setError(null);
    } catch (err) {
      console.error('Error fetching stats:', err);
      setError('Failed to connect to backend');
      setIsConnected(false);
    }
  };

  // Fetch transactions (public or user-specific)
  const fetchTransactions = async () => {
    try {
      const endpoint = isAuthenticated ? '/user/transactions' : '/transactions';
      const response = await fetch(`${API_BASE_URL}${endpoint}?limit=50`, {
        headers: getHeaders()
      });
      
      if (!response.ok) throw new Error('Failed to fetch transactions');
      const data = await response.json();
      
      const transformedData = data.map(tx => {
        // Determine which address is the whale (the one being monitored)
        const fromLabel = tx.from_label;
        const toLabel = tx.to_label;
        
        // If from_label exists and is not just an address, it's a monitored whale
        const isFromWhale = fromLabel && !fromLabel.startsWith('0x');
        const isToWhale = toLabel && !toLabel.startsWith('0x');
        
        return {
          id: tx.id,
          timestamp: new Date(tx.timestamp * 1000),
          from: tx.from_address,
          to: tx.to_address,
          fromLabel: fromLabel,
          toLabel: toLabel,
          whaleAddress: isFromWhale ? tx.from_address : tx.to_address,
          whaleLabel: isFromWhale ? fromLabel : (isToWhale ? toLabel : formatAddress(tx.from_address)),
          otherAddress: isFromWhale ? tx.to_address : tx.from_address,
          otherLabel: isFromWhale ? toLabel : fromLabel,
          direction: isFromWhale ? 'outgoing' : 'incoming',
          type: tx.tx_type,
          value: tx.value,
          gasPrice: parseFloat(tx.gas_price).toFixed(0),
          isLarge: tx.is_large === 1
        };
      });
      
      setTransactions(transformedData);
    } catch (err) {
      console.error('Error fetching transactions:', err);
    }
  };

  // Fetch gas history
  const fetchGasHistory = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/gas-history?limit=20`);
      if (!response.ok) throw new Error('Failed to fetch gas history');
      const data = await response.json();
      
      const transformedData = data.reverse().map(item => ({
        time: new Date(item.timestamp * 1000).toLocaleTimeString(),
        gas: item.gas_price
      }));
      
      setGasHistory(transformedData);
    } catch (err) {
      console.error('Error fetching gas history:', err);
    }
  };

  // Fetch whale wallets (public or user-specific)
  const fetchWhales = async () => {
    try {
      const endpoint = isAuthenticated ? '/user/wallets' : '/whales';
      const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        headers: getHeaders()
      });
      
      if (!response.ok) throw new Error('Failed to fetch whales');
      const data = await response.json();
      setWhaleWallets(data);
    } catch (err) {
      console.error('Error fetching whales:', err);
    }
  };

  // Check backend health
  const checkHealth = async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/health`);
      if (response.ok) {
        setIsConnected(true);
        setError(null);
      }
    } catch (err) {
      setIsConnected(false);
      setError('Backend not responding');
    }
  };

  // Helper to find whale label
  const getWhaleLabel = (address) => {
    const whale = whaleWallets.find(w => w.address.toLowerCase() === address?.toLowerCase());
    return whale ? whale.label : null;
  };

  // Delete wallet (user only)
  const deleteWallet = async (walletId) => {
    if (!confirm('Are you sure you want to stop tracking this wallet?')) return;
    
    try {
      const response = await fetch(`${API_BASE_URL}/user/wallets/${walletId}`, {
        method: 'DELETE',
        headers: getHeaders()
      });
      
      if (response.ok) {
        fetchWhales();
        fetchTransactions();
        fetchStats();
      }
    } catch (err) {
      console.error('Error deleting wallet:', err);
    }
  };

  // Initial fetch
  useEffect(() => {
    checkHealth();
    fetchStats();
    fetchTransactions();
    fetchGasHistory();
    fetchWhales();
  }, [isAuthenticated]);

  // Poll for updates every 5 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      fetchStats();
      fetchTransactions();
      fetchGasHistory();
      fetchWhales();
    }, 5000);

    return () => clearInterval(interval);
  }, [isAuthenticated]);

  const formatTime = (date) => date.toLocaleTimeString();
  const formatAddress = (addr) => addr ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : 'N/A';

  // Handle auth form submission
  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');

    if (!isLoginMode && authPassword !== authConfirmPassword) {
      setAuthError('Passwords do not match');
      return;
    }

    setAuthLoading(true);

    const result = isLoginMode 
      ? await login(authEmail, authPassword)
      : await signup(authEmail, authPassword);

    setAuthLoading(false);

    if (result.success) {
      setShowAuthModal(false);
      setAuthEmail('');
      setAuthPassword('');
      setAuthConfirmPassword('');
      setAuthError('');
    } else {
      setAuthError(result.error);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header with auth */}
        <div className="mb-8 relative z-10">
          <div className="absolute inset-0 bg-gradient-to-r from-blue-500/20 to-purple-500/20 blur-3xl -z-10"></div>
          <div className="flex items-center justify-between mb-3 relative z-20">
            <div className="flex items-center gap-4">
              <div className="relative">
                <Activity className="w-10 h-10 text-blue-400" />
                <div className="absolute inset-0 bg-blue-400 blur-xl opacity-50 -z-10"></div>
              </div>
              <div>
                <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
                  Whale Wallet Monitor
                </h1>
                <p className="text-gray-400 text-sm mt-1">Real-time Ethereum whale transaction tracking</p>
              </div>
            </div>
            
            {/* Auth buttons */}
            <div className="flex items-center gap-4 relative z-30">
              {/* Connection Status */}
              <div className="flex items-center gap-2 bg-slate-800/50 backdrop-blur-xl rounded-full px-4 py-2 border border-slate-700/50">
                <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`}></span>
                <span className="text-sm text-gray-300">
                  {isConnected ? 'Connected' : error || 'Disconnected'}
                </span>
              </div>

              {/* User menu */}
              {isAuthenticated ? (
                <div className="flex items-center gap-3">
                  <div className="bg-slate-800/50 backdrop-blur-xl rounded-full px-4 py-2 border border-slate-700/50 flex items-center gap-2">
                    <User className="w-4 h-4 text-blue-400" />
                    <span className="text-sm text-gray-300">{user?.email}</span>
                  </div>
                  <button
                    onClick={logout}
                    className="bg-red-500/10 hover:bg-red-500/20 border border-red-500/50 text-red-400 px-4 py-2 rounded-full transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span className="text-sm font-medium">Logout</span>
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => {
                    console.log('Button clicked!');
                    setShowAuthModal(true);
                  }}
                  className="bg-gradient-to-r from-blue-500 to-purple-500 hover:from-blue-600 hover:to-purple-600 text-white px-6 py-2 rounded-full font-semibold transition-all shadow-lg cursor-pointer hover:scale-105 active:scale-95"
                >
                  Login / Sign Up
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="group relative bg-gradient-to-br from-slate-800/80 to-slate-900/80 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 hover:border-green-500/50 transition-all duration-300 hover:shadow-lg hover:shadow-green-500/20">
            <div className="flex items-center justify-between mb-3">
              <span className="text-gray-400 text-sm font-medium">Total Volume</span>
              <div className="p-2 bg-green-500/10 rounded-lg group-hover:bg-green-500/20 transition-colors">
                <DollarSign className="w-5 h-5 text-green-400" />
              </div>
            </div>
            <div className="text-3xl font-bold text-white mb-1">{stats.totalVolume.toFixed(2)}</div>
            <div className="text-sm text-gray-500">ETH</div>
          </div>
          
          <div className="group relative bg-gradient-to-br from-slate-800/80 to-slate-900/80 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 hover:border-yellow-500/50 transition-all duration-300 hover:shadow-lg hover:shadow-yellow-500/20">
            <div className="flex items-center justify-between mb-3">
              <span className="text-gray-400 text-sm font-medium">Avg Gas Price</span>
              <div className="p-2 bg-yellow-500/10 rounded-lg group-hover:bg-yellow-500/20 transition-colors">
                <Zap className="w-5 h-5 text-yellow-400" />
              </div>
            </div>
            <div className="text-3xl font-bold text-white mb-1">{stats.avgGasPrice}</div>
            <div className="text-sm text-gray-500">Gwei</div>
          </div>
          
          <div className="group relative bg-gradient-to-br from-slate-800/80 to-slate-900/80 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 hover:border-red-500/50 transition-all duration-300 hover:shadow-lg hover:shadow-red-500/20">
            <div className="flex items-center justify-between mb-3">
              <span className="text-gray-400 text-sm font-medium">Large Transactions</span>
              <div className="p-2 bg-red-500/10 rounded-lg group-hover:bg-red-500/20 transition-colors">
                <AlertCircle className="w-5 h-5 text-red-400" />
              </div>
            </div>
            <div className="text-3xl font-bold text-white mb-1">{stats.largeTransactions}</div>
            <div className="text-sm text-gray-500">Alerts</div>
          </div>
          
          <div className="group relative bg-gradient-to-br from-slate-800/80 to-slate-900/80 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 hover:border-blue-500/50 transition-all duration-300 hover:shadow-lg hover:shadow-blue-500/20">
            <div className="flex items-center justify-between mb-3">
              <span className="text-gray-400 text-sm font-medium">{isAuthenticated ? 'My Wallets' : 'Active Whales'}</span>
              <div className="p-2 bg-blue-500/10 rounded-lg group-hover:bg-blue-500/20 transition-colors">
                <TrendingUp className="w-5 h-5 text-blue-400" />
              </div>
            </div>
            <div className="text-3xl font-bold text-white mb-1">{stats.activeWhales}</div>
            <div className="text-sm text-gray-500">Monitored</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Monitored Wallets */}
          <div className="bg-gradient-to-br from-slate-800/80 to-slate-900/80 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 shadow-xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl font-bold flex items-center gap-2 text-white">
                <div className="p-2 bg-blue-500/10 rounded-lg">
                  <Activity className="w-5 h-5 text-blue-400" />
                </div>
                {isAuthenticated ? 'My Wallets' : 'Monitored Wallets'}
              </h2>
              {isAuthenticated && (
                <button
                  onClick={() => setShowAddWalletModal(true)}
                  className="p-2 bg-green-500/10 hover:bg-green-500/20 border border-green-500/50 rounded-lg transition-colors"
                  title="Add wallet"
                >
                  <Plus className="w-5 h-5 text-green-400" />
                </button>
              )}
            </div>
            <div className="space-y-3">
              {whaleWallets.length === 0 ? (
                <div className="text-center text-gray-500 py-8">
                  <p className="text-sm">
                    {isAuthenticated ? 'No wallets tracked yet. Add one to get started!' : 'Loading whale wallets...'}
                  </p>
                </div>
              ) : (
                whaleWallets.map((whale, idx) => (
                  <div key={whale.id || idx} className="group relative bg-gradient-to-br from-slate-900/90 to-slate-800/90 rounded-xl p-4 border border-slate-700/50 hover:border-blue-500/50 transition-all duration-300 hover:shadow-lg hover:shadow-blue-500/10">
                    <div className="flex items-center justify-between mb-2">
                      <span className="font-semibold text-blue-400">{whale.label}</span>
                      <div className="flex items-center gap-2">
                        {isAuthenticated && whale.id && (
                          <button
                            onClick={() => deleteWallet(whale.id)}
                            className="opacity-0 group-hover:opacity-100 text-red-400 hover:text-red-300 transition-all text-xs"
                          >
                            Remove
                          </button>
                        )}
                        <span className="text-xs text-gray-500">Live</span>
                        <span className="relative flex h-3 w-3">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-3 w-3 bg-green-500"></span>
                        </span>
                      </div>
                    </div>
                    <div className="text-xs text-gray-400 font-mono mb-2 bg-slate-950/50 px-2 py-1 rounded">
                      {whale.shortAddress || whale.address}
                    </div>
                    {isAuthenticated && whale.threshold && (
                      <div className="text-xs text-gray-500">
                        Alert threshold: {whale.threshold} ETH
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Transaction Feed */}
          <div className="lg:col-span-2 bg-gradient-to-br from-slate-800/80 to-slate-900/80 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 shadow-xl flex flex-col">
            <h2 className="text-xl font-bold mb-5 flex items-center gap-2 text-white">
              <div className="p-2 bg-purple-500/10 rounded-lg">
                <Clock className="w-5 h-5 text-purple-400" />
              </div>
              Live Transaction Feed
            </h2>
            <div className="space-y-3 flex-1 overflow-y-auto pr-2 custom-scrollbar" style={{ maxHeight: `${whaleWallets.length * 100 + 200}px`, minHeight: '400px' }}>
              {transactions.length === 0 ? (
                <div className="text-center text-gray-500 py-12">
                  <div className="inline-flex items-center justify-center w-16 h-16 bg-slate-800 rounded-full mb-4">
                    <Clock className="w-8 h-8 text-gray-600 animate-pulse" />
                  </div>
                  <p>{isConnected ? 'Waiting for transactions...' : 'Connect backend to see transactions'}</p>
                </div>
              ) : (
                transactions.map((tx) => (
                  <div 
                    key={tx.id} 
                    className={`group relative bg-gradient-to-br from-slate-900/90 to-slate-800/90 rounded-xl p-4 border transition-all duration-300 ${
                      tx.isLarge 
                        ? 'border-red-500/50 bg-red-950/20 shadow-lg shadow-red-500/10' 
                        : 'border-slate-700/50 hover:border-purple-500/50'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="font-bold text-blue-400">{tx.whaleLabel}</span>
                          {tx.isLarge && (
                            <span className="bg-gradient-to-r from-red-500 to-orange-500 text-white text-xs px-2 py-1 rounded-full font-bold">
                              🐋 LARGE
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs flex-wrap">
                          <div className="flex items-center gap-1 bg-slate-950/50 px-2 py-1 rounded">
                            <span className="text-gray-400">{tx.whaleLabel}</span>
                            <span className="text-gray-600 font-mono text-[10px]">({formatAddress(tx.whaleAddress)})</span>
                          </div>
                          <span className={`${tx.direction === 'outgoing' ? 'text-red-400' : 'text-green-400'} text-base`}>
                            {tx.direction === 'outgoing' ? '→' : '←'}
                          </span>
                          <div className="flex items-center gap-1 bg-slate-950/50 px-2 py-1 rounded">
                            <span className="text-gray-400">
                              {tx.otherLabel && !tx.otherLabel.startsWith('0x') ? tx.otherLabel : formatAddress(tx.otherAddress)}
                            </span>
                            {tx.otherLabel && !tx.otherLabel.startsWith('0x') && (
                              <span className="text-gray-600 font-mono text-[10px]">({formatAddress(tx.otherAddress)})</span>
                            )}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs text-gray-500 bg-slate-950/50 px-2 py-1 rounded whitespace-nowrap ml-2">{formatTime(tx.timestamp)}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-sm">
                      <div className="bg-slate-950/30 p-2 rounded-lg">
                        <div className="text-gray-500 text-xs mb-1">Type</div>
                        <div className="text-gray-200 font-medium">{tx.type}</div>
                      </div>
                      <div className="bg-slate-950/30 p-2 rounded-lg">
                        <div className="text-gray-500 text-xs mb-1">Value</div>
                        <div className={`font-bold ${tx.direction === 'outgoing' ? 'text-red-400' : 'text-green-400'}`}>
                          {parseFloat(tx.value).toFixed(4)} ETH
                        </div>
                      </div>
                      <div className="bg-slate-950/30 p-2 rounded-lg">
                        <div className="text-gray-500 text-xs mb-1">Gas</div>
                        <div className="text-yellow-400 font-bold">{tx.gasPrice} Gwei</div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Gas Chart */}
        <div className="mt-6 bg-gradient-to-br from-slate-800/80 to-slate-900/80 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 shadow-xl">
          <h2 className="text-xl font-bold mb-5 flex items-center gap-2 text-white">
            <div className="p-2 bg-yellow-500/10 rounded-lg">
              <Zap className="w-5 h-5 text-yellow-400" />
            </div>
            Gas Price Trend
          </h2>
          <div className="h-40 flex items-end gap-1 bg-slate-950/30 rounded-lg p-4">
            {gasHistory.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-gray-500">
                {isConnected ? 'Collecting data...' : 'Backend not connected'}
              </div>
            ) : (
              gasHistory.map((point, idx) => (
                <div
                  key={idx}
                  className="flex-1 bg-gradient-to-t from-yellow-500 via-yellow-400 to-yellow-300 rounded-t transition-all duration-500 hover:from-yellow-400 hover:via-yellow-300 hover:to-yellow-200 cursor-pointer relative group"
                  style={{ height: `${Math.min((point.gas / 100) * 100, 100)}%`, minHeight: '8px' }}
                >
                  <div className="absolute -top-8 left-1/2 transform -translate-x-1/2 bg-slate-900 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-10">
                    {point.gas} Gwei
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="flex justify-between text-xs text-gray-500 mt-3 px-4">
            <span>Earlier</span>
            <span>Now</span>
          </div>
        </div>
      </div>

      {/* Auth Modal - Inline version */}
      {showAuthModal && (
        <div className="fixed inset-0 z-[999] flex items-center justify-center bg-black bg-opacity-70 backdrop-blur-md">
          <div className="relative w-full max-w-md mx-4">
            <div className="bg-slate-900 rounded-2xl p-8 border border-slate-700 shadow-2xl">
              <button
                onClick={() => setShowAuthModal(false)}
                className="absolute top-4 right-4 text-gray-400 hover:text-white transition-colors"
              >
                <X className="w-6 h-6" />
              </button>

              <div className="mb-6">
                <h2 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent mb-2">
                  {isLoginMode ? 'Welcome Back' : 'Create Account'}
                </h2>
                <p className="text-gray-400">
                  {isLoginMode ? 'Login to track your whale wallets' : 'Start monitoring Ethereum whales'}
                </p>
              </div>

              {authError && (
                <div className="mb-4 p-3 bg-red-500 bg-opacity-10 border border-red-500 border-opacity-50 rounded-lg text-red-400 text-sm">
                  {authError}
                </div>
              )}

              <form onSubmit={handleAuthSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">Email</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="email"
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-10 pr-4 py-3 text-white focus:outline-none focus:border-blue-500"
                      placeholder="your@email.com"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <input
                      type="password"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-10 pr-4 py-3 text-white focus:outline-none focus:border-blue-500"
                      placeholder="••••••••"
                      required
                      minLength={6}
                    />
                  </div>
                </div>

                {!isLoginMode && (
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">Confirm Password</label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                      <input
                        type="password"
                        value={authConfirmPassword}
                        onChange={(e) => setAuthConfirmPassword(e.target.value)}
                        className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-10 pr-4 py-3 text-white focus:outline-none focus:border-blue-500"
                        placeholder="••••••••"
                        required
                        minLength={6}
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full bg-gradient-to-r from-blue-500 to-purple-500 text-white font-semibold py-3 rounded-lg hover:from-blue-600 hover:to-purple-600 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {authLoading ? (
                    <>
                      <Loader className="w-5 h-5 animate-spin" />
                      {isLoginMode ? 'Logging in...' : 'Creating account...'}
                    </>
                  ) : (
                    isLoginMode ? 'Login' : 'Sign Up'
                  )}
                </button>
              </form>

              <div className="mt-6 text-center">
                <p className="text-gray-400 text-sm">
                  {isLoginMode ? "Don't have an account?" : 'Already have an account?'}
                  <button
                    onClick={() => {
                      setIsLoginMode(!isLoginMode);
                      setAuthError('');
                      setAuthConfirmPassword('');
                    }}
                    className="ml-2 text-blue-400 hover:text-blue-300 font-semibold"
                  >
                    {isLoginMode ? 'Sign Up' : 'Login'}
                  </button>
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      <AddWalletModal 
        isOpen={showAddWalletModal} 
        onClose={() => setShowAddWalletModal(false)}
        onWalletAdded={() => {
          fetchWhales();
          fetchTransactions();
          fetchStats();
        }}
      />

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 8px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(15, 23, 42, 0.3);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(100, 116, 139, 0.5);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(100, 116, 139, 0.7);
        }
      `}</style>
    </div>
  );
};

export default WhaleMonitor;