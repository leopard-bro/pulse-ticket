/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: {
          50: '#FCFBF7',
          100: '#F6F2E9',
          200: '#ECE5D8',
          300: '#DFD6C5',
          400: '#CBBFA9'
        },
        cinnabar: {
          50: '#FCF3F0',
          100: '#F8E2DC',
          200: '#EFC5BA',
          500: '#B73F30',
          600: '#9E2F23',
          700: '#7F2218',
          800: '#631A12'
        },
        ink: {
          400: '#9E9587',
          500: '#786F63',
          600: '#5C5449',
          700: '#443E36',
          800: '#2A2621',
          900: '#1A1714',
          950: '#110F0D'
        },
        gilt: {
          50: '#FBF7EC',
          100: '#F4E9CE',
          200: '#E8D4A6',
          300: '#D8B978',
          500: '#B68B40',
          600: '#8F6A29'
        },
        bronze: {
          50: '#EDF4F1',
          100: '#D8EAE3',
          200: '#B4D5C9',
          600: '#2C6B5B',
          700: '#225548',
          800: '#1A4036'
        }
      },
      fontFamily: {
        serif: ['"Noto Serif SC"', '"Source Han Serif SC"', '"Songti SC"', '"STSong"', 'Georgia', 'serif'],
        sans: ['"Noto Sans SC"', '"Inter"', '"PingFang SC"', '"Hiragino Sans GB"', '"Microsoft YaHei"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"SFMono-Regular"', 'Consolas', 'monospace']
      },
      boxShadow: {
        curatorial: '0 10px 30px -14px rgba(26, 23, 20, 0.14), 0 2px 8px -2px rgba(26, 23, 20, 0.06)',
        'curatorial-lg': '0 22px 48px -20px rgba(26, 23, 20, 0.22), 0 4px 14px -4px rgba(26, 23, 20, 0.08)'
      }
    }
  },
  plugins: []
}
