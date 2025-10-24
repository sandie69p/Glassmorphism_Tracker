// server.js

const express = require('express');
const axios = require('axios');
const app = express();
const PORT = 3000;

// URL di base dell'API di Binance (dati spot)
const BINANCE_API_URL = 'https://api.binance.com/api/v3/klines';

// Mappatura delle criptovalute e degli intervalli supportati
// Useremo la coppia EUR per coerenza con il frontend
const SUPPORTED_PAIRS = {
    'btc': 'BTCEUR',
    'eth': 'ETHEUR',
    'sol': 'SOLEUR'
};

const SUPPORTED_INTERVALS = ['1h', '2h', '4h', '1d', '1w']; // Aggiungiamo 1w (settimana)

// Middleware per abilitare CORS
app.use((req, res, next) => {
    // Permette le richieste dal tuo server locale Python (es. http://localhost:8000)
    res.header('Access-Control-Allow-Origin', '*'); 
    res.header('Access-Control-Allow-Methods', 'GET');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    next();
});

/**
 * Endpoint unificato per ottenere i dati delle candele.
 * Esempio URL: /api/klines?symbol=btc&interval=4h&limit=50
 */
app.get('/api/klines', async (req, res) => {
    const symbolId = req.query.symbol;   // Es. 'btc'
    const interval = req.query.interval; // Es. '1h', '1d'
    const limit = req.query.limit || 100;

    // 1. Validazione dei parametri
    if (!SUPPORTED_PAIRS[symbolId] || !SUPPORTED_INTERVALS.includes(interval)) {
        return res.status(400).json({ error: 'Simbolo o intervallo non supportato.' });
    }

    const binanceSymbol = SUPPORTED_PAIRS[symbolId];

    try {
        const response = await axios.get(BINANCE_API_URL, {
            params: {
                symbol: binanceSymbol,
                interval: interval,
                limit: limit 
            }
        });

        // 2. Formattazione dei dati
        const formattedData = response.data.map(kline => ({
            timestamp: kline[0], 
            open: parseFloat(kline[1]),
            high: parseFloat(kline[2]),
            low: parseFloat(kline[3]),
            close: parseFloat(kline[4]),
            volume: parseFloat(kline[5]) 
        }));

        res.json(formattedData);

    } catch (error) {
        console.error(`Errore nel fetch dei dati di Binance per ${binanceSymbol}:`, error.message);
        // Spesso Binance restituisce un errore 400 se i parametri sono troppo lunghi o invalidi.
        res.status(500).json({ error: `Impossibile recuperare i dati da Binance. Causa: ${error.message}` });
    }
});

app.listen(PORT, () => {
    console.log(`✅ Server Node.js in ascolto su http://localhost:${PORT}`);
    console.log(`Endpoint dati: http://localhost:${PORT}/api/klines?symbol={btc|eth|sol}&interval={1h|2h|4h|1d|1w}`);
});
