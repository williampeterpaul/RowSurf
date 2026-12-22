export interface Order {
  by: string;
  order: 'asc' | 'desc';
}

export const sort = {
  options: { date: 'Date added' },
  default: 'date-asc'
};
