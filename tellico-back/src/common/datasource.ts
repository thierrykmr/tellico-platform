import { entities } from '../common/entities';
import { DataSource, DataSourceOptions } from 'typeorm';

const isProd =
  process.env.PROD === 'true' || process.env.NODE_ENV === 'production';

export let dataSourceOptions: DataSourceOptions = {
  type: 'mysql',
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT || '3306', 10),
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  connectTimeout: 60000,
  extra: {
    connectionLimit: 10,
  },
};

if (isProd) {
  dataSourceOptions = {
    ...dataSourceOptions,
    entities: ['dist/src/module/**/entities/*.entity.js'],
    migrations: ['dist/db/migrations/*.js'],
    synchronize: false,
  };
} else {
  dataSourceOptions = {
    ...dataSourceOptions,
    entities,
    migrations: ['db/migrations/*.ts'],
    synchronize: process.env.DB_SYNCHRONIZE === 'true',
  };
}

export default new DataSource(dataSourceOptions);