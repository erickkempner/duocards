import React from 'react';

type HeatmapProps = {
  data: { review_date: string; cards_reviewed: number }[];
};

export default function Heatmap({ data }: HeatmapProps) {
  const WEEKS = 15;
  const today = new Date();
  
  // Normalize today to end of the current day
  const endDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  
  // Find the start date (15 weeks ago from the Sunday of the current week)
  const currentDayOfWeek = endDate.getDay(); // 0 (Sun) to 6 (Sat)
  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - currentDayOfWeek - (WEEKS - 1) * 7);

  // Map data by date string
  const countsByDate: Record<string, number> = {};
  data.forEach(d => {
    countsByDate[d.review_date] = d.cards_reviewed;
  });

  // Generate grid: 7 rows (days), WEEKS columns
  const grid = Array.from({ length: 7 }, () => Array(WEEKS).fill(null));

  let maxCount = 1;
  data.forEach(d => { if (d.cards_reviewed > maxCount) maxCount = d.cards_reviewed; });

  const getColor = (count: number) => {
    if (count === 0) return 'var(--color-border)';
    const intensity = count / maxCount;
    if (intensity < 0.25) return '#b2f08c'; // Light green
    if (intensity < 0.5) return '#58CC02';  // Primary green
    if (intensity < 0.75) return '#46A302'; // Dark green
    return '#3fa801';                       // Darker green
  };

  for (let w = 0; w < WEEKS; w++) {
    for (let d = 0; d < 7; d++) {
      const cellDate = new Date(startDate);
      cellDate.setDate(cellDate.getDate() + (w * 7) + d);
      
      const dateStr = cellDate.toISOString().split('T')[0];
      const isFuture = cellDate > endDate;
      
      let count = 0;
      if (countsByDate[dateStr]) {
        count = countsByDate[dateStr];
      }

      grid[d][w] = { date: dateStr, count, isFuture };
    }
  }

  const dayLabels = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

  return (
    <div style={{ display: 'flex', gap: 8, width: '100%', overflowX: 'auto', paddingBottom: 8 }}>
      {/* Day Labels */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, paddingTop: 2 }}>
        {dayLabels.map((label, i) => (
          <div key={i} style={{ height: 14, fontSize: 10, color: 'var(--color-text-light)', lineHeight: '14px', fontWeight: 800 }}>
            {i % 2 === 1 ? label : ''}
          </div>
        ))}
      </div>

      {/* Grid */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {grid.map((row, dayIndex) => (
          <div key={dayIndex} style={{ display: 'flex', gap: 4 }}>
            {row.map((cell, weekIndex) => (
              <div
                key={weekIndex}
                title={cell.isFuture ? '' : `${cell.count} cards em ${cell.date}`}
                style={{
                  width: 14,
                  height: 14,
                  backgroundColor: cell.isFuture ? 'transparent' : getColor(cell.count),
                  borderRadius: 3,
                  flexShrink: 0
                }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
