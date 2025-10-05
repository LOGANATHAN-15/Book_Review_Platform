import React from 'react';
import { Link, useNavigate } from 'react-router-dom';

function Navbar() {
  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem('token');
    navigate('/login');
  };

  const isLoggedIn = !!localStorage.getItem('token');

  return (
    <nav style={{ backgroundColor: '#008080', padding: '1rem', color: '#fff' }}>
      <Link to="/" style={{ marginRight: '1rem', color: 'white', textDecoration: 'none' }}>Home</Link>
      {!isLoggedIn ? (
        <>
          <Link to="/login" style={{ marginRight: '1rem', color: 'white', textDecoration: 'none' }}>Login</Link>
          <Link to="/signup" style={{ color: 'white', textDecoration: 'none' }}>Signup</Link>
        </>
      ) : (
        <button onClick={handleLogout} style={{ background: 'transparent', border: 'none', color: 'white', cursor: 'pointer' }}>Logout</button>
      )}
    </nav>
  );
}

export default Navbar;
