// script.js

// URL che punta al tuo server Node.js (necessario che sia in esecuzione sulla porta 3000)
const BACKEND_URL = 'http://localhost:3000/api/klines';

// Definiamo le monete supportate e l'intervallo iniziale
const CRYPTO_DATA = [
    // PERCORSI LOCALI AGGIORNATI
    { id: 'btc', name: 'Bitcoin', symbol: 'BTC', initialInterval: '1d', icon: './svg/bitcoin.svg' },
    { id: 'eth', name: 'Ethereum', symbol: 'ETH', initialInterval: '4h', icon: './svg/ethereum.svg' },
    { id: 'sol', name: 'Solana', symbol: 'SOL', initialInterval: '1d', icon: './svg/solana.svg' },
];

// Opzioni di intervallo disponibili per i pulsanti 
const INTERVAL_OPTIONS = [
    { key: '1h', label: '1 Ora' },
    { key: '2h', label: '2 Ore' },
    { key: '4h', label: '4 Ore' },
    { key: '1d', label: 'Giorno' },
    { key: '1w', label: 'Settimana' },
];

const coinListContainer = document.getElementById('coin-list-container');
let activeChartInstances = {}; 
const CURRENCY = 'EUR'; 
const CURRENCY_SYMBOL = '€';

// ===================================
// Funzioni di Utilities (API)
// ===================================

async function fetchChartData(symbolId, interval) {
    const url = `${BACKEND_URL}?symbol=${symbolId}&interval=${interval}&limit=100`;
    
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Errore fetching dati per ${symbolId}: ${response.status}. Controlla il server Node.js.`);
    }
    const data = await response.json();

    if (data.error) {
         throw new Error(`Errore backend: ${data.error}`);
    }
    return data;
}

// ===================================
// Funzioni di Rendering
// ===================================

function updateCardHeader(coinId, data) {
    const card = document.getElementById(`card-${coinId}`);
    if (!card || data.length < 2) {
        card.querySelector('.price').textContent = 'N/D';
        card.querySelector('.change').textContent = '--';
        return;
    }

    const currentPrice = data[data.length - 1].close; 
    const initialPrice = data[0].close; 
    const changePercent = ((currentPrice - initialPrice) / initialPrice) * 100;
    
    const priceFormatted = new Intl.NumberFormat('it-IT', { 
        style: 'currency', 
        currency: CURRENCY, 
        minimumFractionDigits: 2 
    }).format(currentPrice);
    
    const changeFormatted = `${(changePercent >= 0 ? '+' : '')}${changePercent.toFixed(2)}%`;
    const priceChangeClass = changePercent >= 0 ? 'positive-change' : 'negative-change';

    card.querySelector('.price').textContent = priceFormatted;
    card.querySelector('.change').textContent = changeFormatted;
    card.querySelector('.change').className = `change ${priceChangeClass}`;
}


/**
 * Inizializza o aggiorna un grafico Chart.js con linea di riferimento e riempimento dinamico.
 */
function drawChart(coinId, interval, data) {
    const ctx = document.getElementById(`chart-${coinId}`).getContext('2d');
    
    // I prezzi e i dati di base
    const initialPrice = data[0].close; 
    const chartData = data.map(d => d.close);
    
    // Colori
    const colorPositiveLine = '#2ecc71'; 
    const colorNegativeLine = '#e74c3c'; 
    const colorPositiveFill = 'rgba(46, 204, 113, 0.4)'; 
    const colorNegativeFill = 'rgba(231, 76, 60, 0.4)';  

    // Labels X-Axis (omesso)
    const chartLabels = data.map(d => {
        const date = new Date(d.timestamp);
        if (['1h', '2h', '4h'].includes(interval)) {
            return date.toLocaleTimeString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
        }
        return date.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
    });

    // ------------------------------------------------------------------
    // Preparazione dei dati per la linea dinamica (LOGICA CONTINUITÀ MANTENUTA)
    // ------------------------------------------------------------------
    
    const dataPositive = [];
    const dataNegative = [];
    
    // Aggiungiamo il primo punto 
    dataPositive.push(chartData[0] >= initialPrice ? chartData[0] : null);
    dataNegative.push(chartData[0] < initialPrice ? chartData[0] : null);

    // Iteriamo dal secondo punto (i=1)
    for (let i = 1; i < chartData.length; i++) {
        const currentPrice = chartData[i];
        const previousPrice = chartData[i - 1];

        const isCurrentPositive = currentPrice >= initialPrice;
        const isPreviousPositive = previousPrice >= initialPrice;
        
        // Logica principale per i punti normali
        if (isCurrentPositive) {
            dataPositive.push(currentPrice);
            dataNegative.push(null);
        } else {
            dataPositive.push(null);
            dataNegative.push(currentPrice);
        }

        // Gestione dell'intersezione (FIX CONTINUITÀ)
        if (isCurrentPositive !== isPreviousPositive) {
            const slope = (currentPrice - previousPrice);
            const t = (initialPrice - previousPrice) / slope; 
            const intersectionPrice = previousPrice + slope * t; 
            
            if (isPreviousPositive) {
                // Precedente era positivo (finisce), attuale è negativo (inizia)
                dataPositive[i - 1] = intersectionPrice; // Segmento positivo finisce qui
                dataNegative[i] = intersectionPrice;     // Segmento negativo inizia qui
            } else {
                // Precedente era negativo (finisce), attuale è positivo (inizia)
                dataNegative[i - 1] = intersectionPrice; // Segmento negativo finisce qui
                dataPositive[i] = intersectionPrice;     // Segmento positivo inizia qui
            }
        }
    }


    // ------------------------------------------------------------------
    // I Dataset (Riempimento Corretto)
    // ------------------------------------------------------------------

    // 3. Linea di Riferimento (Prezzo Iniziale) - DEVE ESSERE DEFINITO PER PRIMO
    const initialPriceDataset = {
        label: `Start Price`,
        data: chartData.map(() => initialPrice), 
        type: 'line',
        borderColor: 'rgba(255, 255, 255, 0.8)', 
        borderWidth: 1.5, 
        borderDash: [5, 5], 
        pointRadius: 0,
        fill: false,
        yAxisID: 'y'
    };

    // 1. Linea Positiva (Sopra il valore iniziale)
    const positiveDataset = {
        label: `Prezzo Positivo`,
        data: dataPositive,
        // FIX: Riempie fino al dataset precedente (indice 0 = InitialPriceDataset)
        fill: {
            target: 0, 
            above: colorPositiveFill,
            below: 'rgba(0,0,0,0)' 
        },
        borderColor: colorPositiveLine,
        borderWidth: 2,
        tension: 0.4,
        pointRadius: 0
    };

    // 2. Linea Negativa (Sotto il valore iniziale)
    const negativeDataset = {
        label: `Prezzo Negativo`,
        data: dataNegative,
        // FIX: Riempie fino al dataset precedente (indice 0 = InitialPriceDataset)
        fill: {
            target: 0, 
            above: 'rgba(0,0,0,0)', 
            below: colorNegativeFill
        },
        borderColor: colorNegativeLine,
        borderWidth: 2,
        tension: 0.4,
        pointRadius: 0
    };


    const dataSet = {
        labels: chartLabels,
        // Ordine cruciale: Linea Riferimento (0), Positivo (1), Negativo (2)
        datasets: [initialPriceDataset, positiveDataset, negativeDataset] 
    };
    
    // Calcolo per FIX SCALA Y
    const minVal = Math.min(...chartData, initialPrice);
    const maxVal = Math.max(...chartData, initialPrice);
    const padding = (maxVal - minVal) * 0.15; 

    if (activeChartInstances[coinId]) {
        activeChartInstances[coinId].data = dataSet;
        activeChartInstances[coinId].options.scales.y.min = minVal - padding;
        activeChartInstances[coinId].options.scales.y.max = maxVal + padding;
        activeChartInstances[coinId].update();
    } else {
        activeChartInstances[coinId] = new Chart(ctx, {
            type: 'line', 
            data: dataSet,
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false }, tooltip: { mode: 'index', intersect: false } },
                scales: {
                    y: { 
                        beginAtZero: false, 
                        display: false,
                        min: minVal - padding, 
                        max: maxVal + padding,
                    },
                    x: { display: true, grid: { display: false, color: 'rgba(0,0,0,0.05)' } }
                }
            }
        });
    }
}


/**
 * Genera le card iniziali nell'HTML.
 */
function renderInitialCards() {
    CRYPTO_DATA.forEach(coin => {
        const card = document.createElement('div');
        card.className = 'mini-card';
        card.id = `card-${coin.id}`;
        card.setAttribute('data-coin-id', coin.id);

        const timesetButtons = INTERVAL_OPTIONS.map(opt => `
            <button class="timeset-btn ${opt.key === coin.initialInterval ? 'active' : ''}" 
                    data-timeset="${opt.key}" 
                    onclick="changeTimeset('${coin.id}', '${opt.key}')">
                ${opt.label}
            </button>
        `).join('');

        // AGGIORNATO: Aggiunta delle classi per i colori distintivi
        card.innerHTML = `
            <div class="card-header" onclick="toggleCard('${coin.id}')">
                <span class="symbol-name symbol-name-${coin.id}">
                    <img src="${coin.icon}" alt="${coin.name} Icon" class="coin-icon">
                    <span class="symbol symbol-${coin.id}">${coin.symbol}</span> 
                    <span class="name-${coin.id}">${coin.name}</span>
                </span>
                <span class="price">...</span>
                <span class="change">...</span>
                <span class="arrow">▼</span>
            </div>
            
            <div class="card-details">
                <div class="timeset-controls" id="controls-${coin.id}">
                    ${timesetButtons}
                </div>
                <div class="chart-area-small">
                    <canvas id="chart-${coin.id}"></canvas>
                </div>
            </div>
        `;
        coinListContainer.appendChild(card);
        
        loadInitialHeaderData(coin.id, coin.initialInterval);
    });
}

async function loadInitialHeaderData(coinId, interval) {
    try {
        const data = await fetchChartData(coinId, interval);
        updateCardHeader(coinId, data);
    } catch (error) {
        console.error(`Errore caricamento iniziale per ${coinId}:`, error);
        const card = document.getElementById(`card-${coinId}`);
        card.querySelector('.price').textContent = 'Errore API';
    }
}

window.changeTimeset = async function(coinId, timesetKey) {
    const controls = document.getElementById(`controls-${coinId}`);
    
    controls.querySelectorAll('.timeset-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    controls.querySelector(`[data-timeset="${timesetKey}"]`).classList.add('active');

    try {
        const data = await fetchChartData(coinId, timesetKey);
        updateCardHeader(coinId, data); 
        drawChart(coinId, timesetKey, data);
    } catch (error) {
        alert(`Errore nel caricamento del grafico ${coinId} per ${timesetKey}: ${error.message}`);
        console.error(error);
    }
};

window.toggleCard = async function(coinId) {
    const currentCard = document.getElementById(`card-${coinId}`);
    const detailDiv = currentCard.querySelector('.card-details');
    const arrow = currentCard.querySelector('.arrow');
    const isActive = currentCard.classList.contains('active');

    if (isActive) {
        currentCard.classList.remove('active');
        detailDiv.style.maxHeight = '0';
        arrow.textContent = '▼';
        return;
    }
    
    document.querySelectorAll('.mini-card.active').forEach(card => {
        card.classList.remove('active');
        card.querySelector('.card-details').style.maxHeight = '0';
        card.querySelector('.arrow').textContent = '▼';
    });

    currentCard.classList.add('active');
    
    const initialInterval = CRYPTO_DATA.find(c => c.id === coinId).initialInterval;
    
    try {
        const data = await fetchChartData(coinId, initialInterval);
        
        updateCardHeader(coinId, data);
        drawChart(coinId, initialInterval, data);
        
        setTimeout(() => {
            detailDiv.style.maxHeight = detailDiv.scrollHeight + 'px';
        }, 50);

    } catch (error) {
        alert(`Impossibile aprire il grafico per ${coinId}: ${error.message}`);
        currentCard.classList.remove('active');
        console.error(error);
    }

    arrow.textContent = '▲';
};

document.addEventListener('DOMContentLoaded', () => {
    renderInitialCards();
});
