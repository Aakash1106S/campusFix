'use client';

import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';

interface ChartPoint {
  name: string;
  count: number;
}

interface AnalyticsChartsProps {
  byCategory: ChartPoint[];
  byBuilding: ChartPoint[];
  byStatus: ChartPoint[];
  byDay: ChartPoint[];
}

const PIE_COLORS = [
  '#2563C9',
  '#0B6E97',
  '#10B981',
  '#F59E0B',
  '#8B5CF6',
  '#EF4444',
  '#64748B',
  '#0F2F63',
];

export function AnalyticsCharts({
  byCategory,
  byBuilding,
  byStatus,
  byDay,
}: AnalyticsChartsProps) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Complaint Volume Over Time</CardTitle>
          <CardDescription>Daily submissions from database records</CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {byDay.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-civic-subtle">
              No issue submissions recorded yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={byDay}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="count"
                  stroke="#2563C9"
                  fill="#DCE8FB"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Reports by Category</CardTitle>
          <CardDescription>Distribution across campus infrastructure categories</CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {byCategory.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-civic-subtle">
              No category data available yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={byCategory}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={90}
                  label={({ name, count }) => `${name} (${count})`}
                >
                  {byCategory.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Reports by Campus Building</CardTitle>
          <CardDescription>Hotspot concentration across your organisation&apos;s facilities</CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {byBuilding.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-civic-subtle">
              No building data recorded yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byBuilding}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#5790E6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Workflow Status Breakdown</CardTitle>
          <CardDescription>Current lifecycle distribution</CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {byStatus.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-civic-subtle">
              No status metrics available yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byStatus} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={110}
                  tick={{ fontSize: 11, fill: '#64748B' }}
                />
                <Tooltip />
                <Bar dataKey="count" fill="#2563C9" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
