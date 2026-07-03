import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    mode: 'dark',
    background: {
      default: '#0d1115',
      paper: '#151b21'
    },
    primary: {
      main: '#6fda44'
    },
    secondary: {
      main: '#58a6ff'
    },
    warning: {
      main: '#f0b429'
    },
    error: {
      main: '#ff6b6b'
    }
  },
  shape: {
    borderRadius: 8
  },
  typography: {
    fontFamily: ['Inter', 'Segoe UI', 'Meiryo', 'sans-serif'].join(','),
    button: {
      textTransform: 'none',
      fontWeight: 700
    }
  },
  components: {
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none'
        }
      }
    },
    MuiButton: {
      defaultProps: {
        variant: 'contained'
      }
    }
  }
});
