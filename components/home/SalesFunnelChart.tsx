'use client';

import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export default function SalesFunnelChart({
  data,
  isAdmin,
}: {
  data: { stage: string; count: number }[];
  isAdmin: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
        <CartesianGrid
          strokeDasharray="3 3"
          stroke={isAdmin ? '#1E293B' : '#E5E7EB'}
          vertical={false}
        />
        <XAxis
          dataKey="stage"
          tick={{ fill: isAdmin ? '#FFFFFF' : '#6B7280', fontSize: 11 }}
          axisLine={{ stroke: isAdmin ? '#1E293B' : '#E5E7EB' }}
          tickLine={false}
        />
        <YAxis
          allowDecimals={false}
          tick={{ fill: isAdmin ? '#FFFFFF' : '#6B7280', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
        />
        <Tooltip
          cursor={{
            fill: isAdmin ? 'rgba(255, 255, 255, 0.08)' : 'rgba(21, 128, 61, 0.08)',
          }}
          contentStyle={{
            backgroundColor: isAdmin ? '#0F172A' : '#FFFFFF',
            borderRadius: 10,
            border: `1px solid ${isAdmin ? '#334155' : '#E5E7EB'}`,
            color: isAdmin ? '#FFFFFF' : '#111827',
            fontSize: 12,
          }}
        />
        <Bar
          dataKey="count"
          name="Leads"
          fill={isAdmin ? '#3B82F6' : '#15803D'}
          radius={[6, 6, 0, 0]}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
