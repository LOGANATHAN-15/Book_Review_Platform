import React, { useState } from 'react';

function ReviewForm() {
  const [review, setReview] = useState('');
  const [bookId, setBookId] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();

    const token = localStorage.getItem('token');
    if (!token) return alert('Please login to submit a review');

    try {
      const res = await fetch(`http://localhost:5000/api/books/${bookId}/reviews`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ review }),
      });

      if (res.ok) {
        alert('Review added successfully!');
        setReview('');
        setBookId('');
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ marginTop: '2rem' }}>
      <h3>Add a Review</h3>
      <input
        type="text"
        placeholder="Book ID"
        value={bookId}
        onChange={(e) => setBookId(e.target.value)}
        required
        style={{ marginRight: '1rem' }}
      />
      <input
        type="text"
        placeholder="Write your review"
        value={review}
        onChange={(e) => setReview(e.target.value)}
        required
        style={{ marginRight: '1rem' }}
      />
      <button type="submit">Submit</button>
    </form>
  );
}

export default ReviewForm;
