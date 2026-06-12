import React, { useState, useEffect } from 'react';
import { User, Lock, ArrowRight, Loader2, Mail, CheckCircle2, XCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface AuthProps {
  onLogin: (user: any) => void;
}

export default function Auth({ onLogin }: AuthProps) {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  // Validation states
  const [isEmailValid, setIsEmailValid] = useState<boolean | null>(null);
  const [isValidating, setIsValidating] = useState(false);

  // Reactive Email Validation
  useEffect(() => {
    if (isLogin) return;
    
    const validateEmail = async () => {
      if (!email || !email.includes('@')) {
        setIsEmailValid(null);
        return;
      }

      setIsValidating(true);
      try {
        const res = await fetch('/api/verify_email_identity', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email })
        });
        const data = await res.json();
        setIsEmailValid(data.valid);
      } catch (err) {
        console.error('Email validation error:', err);
        setIsEmailValid(false);
      } finally {
        setIsValidating(false);
      }
    };

    const timer = setTimeout(validateEmail, 500);
    return () => clearTimeout(timer);
  }, [email, isLogin]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!isLogin && password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (!isLogin && !isEmailValid) {
      setError('Please use a valid employee email');
      return;
    }

    setLoading(true);
    setError('');

    const endpoint = isLogin ? '/api/login' : '/api/signup';
    const body = isLogin ? { username, password } : { username, password, email };

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      
      const data = await res.json();
      
      if (res.ok) {
        onLogin(data);
      } else {
        setError(data.detail || 'Authentication failed');
      }
    } catch (err) {
      setError('Connection failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <motion.div 
        className="auth-form-side"
        initial={{ x: -100, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.6 }}
      >
        <div className="auth-content-wrapper">
          <div className="auth-logo-top">
            <img src="/logo.gif" alt="Cognitive AI Logo" />
          </div>

          <h1 className="auth-doom-title">
            <span>C</span>
            <span>O</span>
            <span>N</span>
            <span>A</span>
            <span>I</span>
          </h1>

          <AnimatePresence mode="wait">
            <motion.div
              key={isLogin ? 'login' : 'signup'}
              initial={{ rotateY: 90, opacity: 0 }}
              animate={{ rotateY: 0, opacity: 1 }}
              exit={{ rotateY: -90, opacity: 0 }}
              transition={{ duration: 0.4 }}
              style={{ width: '100%' }}
            >
              <form className="auth-form-editorial" onSubmit={handleSubmit}>
                
                {/* Registration: Email is always on top */}
                {!isLogin && (
                  <div className={`input-group-editorial ${isEmailValid === true ? 'valid' : isEmailValid === false ? 'invalid' : ''}`}>
                    <Mail size={18} className="input-icon" />
                    <input 
                      type="email" 
                      placeholder="Employee Email" 
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required 
                    />
                    <div className="validation-status">
                      {isValidating ? (
                        <Loader2 size={18} className="animate-spin text-muted" />
                      ) : isEmailValid === true ? (
                        <CheckCircle2 size={18} className="status-icon valid" />
                      ) : isEmailValid === false ? (
                        <XCircle size={18} className="status-icon invalid" />
                      ) : null}
                    </div>
                  </div>
                )}

                {/* Login: Username on top | Registration: Show fields only if email valid */}
                <AnimatePresence>
                  {(isLogin || isEmailValid === true) && (
                    <motion.div 
                      className="progressive-fields"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.5, ease: [0.23, 1, 0.32, 1] }}
                      style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}
                    >
                      <motion.div 
                        initial={{ x: -20, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        transition={{ delay: 0.1 }}
                        className="input-group-editorial"
                      >
                        <User size={18} className="input-icon" />
                        <input 
                          type="text" 
                          placeholder="Username" 
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          required 
                        />
                      </motion.div>

                      <motion.div 
                        initial={{ x: -20, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        transition={{ delay: 0.2 }}
                        className="input-group-editorial"
                      >
                        <Lock size={18} className="input-icon" />
                        <input 
                          type="password" 
                          placeholder="Password" 
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          required 
                        />
                      </motion.div>

                      {!isLogin && (
                        <motion.div 
                          initial={{ x: -20, opacity: 0 }}
                          animate={{ x: 0, opacity: 1 }}
                          transition={{ delay: 0.3 }}
                          className="input-group-editorial"
                        >
                          <Lock size={18} className="input-icon" />
                          <input 
                            type="password" 
                            placeholder="Confirm Password" 
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            required 
                          />
                        </motion.div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                {error && <p className="error-msg">{error}</p>}

                {(isLogin || isEmailValid === true) && (
                  <motion.div
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.4 }}
                    style={{ width: '100%', display: 'flex', justifyContent: 'center', flexDirection: 'column', alignItems: 'center' }}
                  >
                    <button 
                      type="submit" 
                      className="auth-circle-btn" 
                      disabled={loading}
                    >
                      {loading ? <Loader2 className="animate-spin" /> : <ArrowRight size={24} />}
                    </button>
                    <span className="auth-btn-label">
                      {isLogin ? 'Sign In' : 'Complete Registration'}
                    </span>
                  </motion.div>
                )}
              </form>
            </motion.div>
          </AnimatePresence>

          <div className="auth-switch">
            <button onClick={() => {
              setIsLogin(!isLogin);
              setError('');
              setIsEmailValid(null);
            }}>
              {isLogin ? "Don't have an account? Sign Up" : "Already have an account? Sign In"}
            </button>
          </div>
        </div>
      </motion.div>
      <div className="auth-visual-side"></div>
    </div>
  );
}
