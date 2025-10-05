import React, { useEffect, useState } from 'react';
import BookList from '../components/BookList';
import ReviewForm from '../components/ReviewForm';

function Home() {
  const [books, setBooks] = useState([]);

  useEffect(() => {
    fetch('http://localhost:5000/api/books')
      .then(res => res.json())
      .then(data => setBooks(data))
      .catch(err => console.error(err));
  }, []);

  return (
    <div style={{ padding: '2rem' }}>
      <h2>Book Reviews</h2>
      <BookList books={books} />
      <ReviewForm />
    </div>
  );
}

export default Home;
