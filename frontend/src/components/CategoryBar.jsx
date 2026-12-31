import React from 'react';

export default function CategoryBar({ categories, counts, selected, onSelect }) {
  const totalCount = Object.values(counts || {}).reduce((acc, n) => acc + n, 0);
  const allItems = ['All', ...categories];

  return (
    <nav className="category-bar" aria-label="News categories">
      <div className="container category-list">
        {allItems.map((category) => {
          const isActive = selected === category;
          const count = category === 'All' ? totalCount : counts?.[category] || 0;

          return (
            <button
              key={category}
              type="button"
              className={`category-pill ${isActive ? 'active' : ''}`}
              onClick={() => onSelect(category)}
              aria-pressed={isActive}
            >
              <span>{category}</span>
              {count > 0 && <span className="pill-count">{count}</span>}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
