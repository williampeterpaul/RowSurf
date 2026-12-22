import catalog from './catalog';
import cells from './cells';
import context from './context';
import csv from './csv';
import fields from './fields';
import filters from './filters';
import integrations from './integrations';
import jobs from './jobs';
import routes from './routes';
import rows from './rows';
import tables from './tables';
import views from './views';

export const tools = [
  ...context,
  ...jobs,
  ...tables,
  ...filters,
  ...rows,
  ...csv,
  ...fields,
  ...integrations,
  ...catalog,
  ...cells,
  ...views,
  ...routes
];
