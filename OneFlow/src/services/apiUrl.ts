export const API_URL = process.env.REACT_APP_API_URL ||
  (process.env.NODE_ENV === 'production' ? 'http://localhost:5000/api' : '/api');
