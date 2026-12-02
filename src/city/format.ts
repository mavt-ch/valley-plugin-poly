import { dateFormat, numberFormat } from '../kit'
import { api } from './runtime'

export function formatNumber(value: number, digits = 0): string {
  return numberFormat(api.ui.language(), { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value)
}

export function formatMetres(value: number, digits = 1): string {
  return `${formatNumber(value, digits)} m`
}

export function formatDate(iso: string): string {
  const date = new Date(`${iso}T12:00:00Z`)
  return Number.isNaN(date.getTime()) ? iso : dateFormat(api.ui.language(), { dateStyle: 'long' }).format(date)
}
