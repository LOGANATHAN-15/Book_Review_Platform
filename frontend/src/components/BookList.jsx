import React from 'react';

function BookList({ books }) {
  return (
    <div>
      {books.length === 0 ? (
        <p>No books available.</p>
      ) : (
        <ul>
          {books.map(book => (
            <li key={book._id} style={{ marginBottom: '1rem' }}>
              <strong>{book.title}</strong> — {book.author}
              <p>{book.reviews?.length || 0} reviews</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default BookList;
