"use strict";

// ── 1. Configuration ────────────────────────────────────────────────────────────
// The list of product categories we show on our dashboard.
const productCategories = ["Electronics", "Clothing", "Books", "Toys", "Food"];

// The colors for each category slice in the pie chart.
const categoryColors = {
    "Electronics": "#3b82f6", // Blue
    "Clothing": "#ec4899",    // Pink
    "Books": "#10b981",       // Green
    "Toys": "#f59e0b",        // Orange
    "Food": "#8b5cf6",        // Purple
};

// ── 2. Local State ─────────────────────────────────────────────────────────────
// We use this object to remember the current sales data.
// It will look something like this inside: { "Electronics": { amountSold: 10, revenue: 3000 }, ... }
const salesData = {};

// ── 3. Server Connection ───────────────────────────────────────────────────────
// SignalR is a library that lets the web browser talk back and forth with the server instantly (like a walkie-talkie).
const serverConnection = new signalR.HubConnectionBuilder()
    .withUrl("/dashboardHub")       // Connect to the specific URL where our Hub lives.
    .withAutomaticReconnect()       // Try to reconnect if the internet drops.
    .build();

// ── 4. HTML Elements ───────────────────────────────────────────────────────────
let salesPieChart; // This will hold our Highcharts pie chart drawing.
const statusDot = document.getElementById("statusDot");
const statusText = document.getElementById("statusText");
const controlsContainer = document.getElementById("salesControls");

// This function just changes the little green/red dot to show if we are connected to the server.
function updateConnectionStatusVisuals(isConnected) {
    if (isConnected) {
        statusDot.className = "w-2.5 h-2.5 rounded-full bg-green-500 inline-block";
        statusText.textContent = "Connected";
        statusText.className = "text-green-400";
    } else {
        statusDot.className = "w-2.5 h-2.5 rounded-full bg-red-500 inline-block";
        statusText.textContent = "Disconnected";
        statusText.className = "text-gray-400";
    }
}

// ── 5. Setup the Chart ─────────────────────────────────────────────────────────
// Highcharts is a library that draws beautiful charts on web pages.
function createEmptyPieChart() {
    // Create an empty starting point for every category (Amount Sold = 0).
    const startingSlices = [];
    for (let i = 0; i < productCategories.length; i++) {
        let categoryName = productCategories[i];
        startingSlices.push({
            name: categoryName,
            y: 0, // 'y' is the size of the slice
            color: categoryColors[categoryName]
        });
    }

    // Tell Highcharts to draw the pie chart inside the HTML element with id="pieChart".
    salesPieChart = Highcharts.chart("pieChart", {
        chart: { type: "pie", backgroundColor: "transparent" },
        title: { text: null }, // No title above the chart
        credits: { enabled: false }, // Hide the Highcharts watermark
        tooltip: {
            // This formatting determines what text shows up when you hover over a slice with your mouse.
            pointFormat: "{series.name}: <b>{point.percentage:.1f}%</b> ($ {point.revenue:,.2f})"
        },
        plotOptions: {
            pie: {
                allowPointSelect: true,
                cursor: "pointer",
                innerSize: "50%", // Makes it look like a donut!
                dataLabels: {
                    enabled: true,
                    format: "<b>{point.name}</b>: {point.percentage:.1f}%",
                    style: { color: "#d1d5db", fontSize: "14px" },
                },
                showInLegend: true,
            },
        },
        legend: {
            itemStyle: { color: "#9ca3af", fontWeight: "normal", fontSize: "14px" },
        },
        series: [{
            name: "Sales Revenue",
            colorByPoint: false,
            data: startingSlices,
        }],
    });
}

// ── 6. Setup the UI Buttons ────────────────────────────────────────────────────
// This creates the "+" and "-" buttons for each category at the bottom of the screen.
function createInteractiveButtons() {
    // Make sure the container is empty first.
    controlsContainer.innerHTML = "";
    
    // Loop through each category to build a box with its name, amount sold, and buttons.
    for (let i = 0; i < productCategories.length; i++) {
        let categoryName = productCategories[i];
        
        // Create the main box (div)
        const box = document.createElement("div");
        box.className = "bg-gray-700 p-3 rounded flex flex-col items-center gap-2 border border-gray-600";
        box.style.borderTopColor = categoryColors[categoryName];
        box.style.borderTopWidth = "3px";

        // Create the title (e.g. "Electronics")
        const title = document.createElement("div");
        title.className = "font-bold text-gray-300";
        title.innerText = categoryName;

        // Create the text that shows how many items we sold (e.g. "0")
        const amountDisplay = document.createElement("div");
        amountDisplay.id = `amount-${categoryName}`; // Give it an ID so we can easily find and update it later
        amountDisplay.className = "text-xl text-white font-mono";
        amountDisplay.innerText = "0";

        // Create a row for the buttons
        const buttonRow = document.createElement("div");
        buttonRow.className = "flex gap-2";

        // Create the "-" button
        const minusButton = document.createElement("button");
        minusButton.className = "bg-red-600 hover:bg-red-500 text-white px-3 py-1 rounded font-bold transition-colors";
        minusButton.innerText = "-";
        // When clicked, try to subtract 1
        minusButton.onclick = function() { changeItemsSold(categoryName, -1); };

        // Create the "+" button
        const plusButton = document.createElement("button");
        plusButton.className = "bg-green-600 hover:bg-green-500 text-white px-3 py-1 rounded font-bold transition-colors";
        plusButton.innerText = "+";
        // When clicked, try to add 1
        plusButton.onclick = function() { changeItemsSold(categoryName, 1); };

        // Put everything together inside the box
        buttonRow.appendChild(minusButton);
        buttonRow.appendChild(plusButton);
        
        box.appendChild(title);
        box.appendChild(amountDisplay);
        box.appendChild(buttonRow);

        // Put the box on the actual web page
        controlsContainer.appendChild(box);
    }
}

// This function runs when a user clicks "+" or "-"
function changeItemsSold(categoryName, amountToChange) {
    // Find out how many items are currently sold, or assume 0 if we don't know
    let currentAmountSold = 0;
    if (salesData[categoryName]) {
        currentAmountSold = salesData[categoryName].amountSold;
    }
    
    // Add the change (e.g. 5 + 1 = 6, or 5 + (-1) = 4)
    let newTotalAmount = currentAmountSold + amountToChange;
    
    // Don't let the sales drop below 0
    if (newTotalAmount < 0) {
        newTotalAmount = 0;
    }
    
    // Tell the C# server about the new amount!
    serverConnection.invoke("UpdateSales", categoryName, newTotalAmount).catch(function (error) {
        console.error("Error talking to server: " + error.toString());
    });
}

// ── 7. Listen for Messages from the Server ─────────────────────────────────────

// The server sends all the sales data when you first connect or click Refresh.
serverConnection.on("AllSalesData", function (dataFromHub) {
    // Loop over the list the server sent us
    for (let i = 0; i < dataFromHub.sales.length; i++) {
        let categoryInfo = dataFromHub.sales[i];
        
        // Save it to our local memory
        salesData[categoryInfo.category] = { amountSold: categoryInfo.amountSold, revenue: categoryInfo.revenue };
        
        // Update the big number shown on the screen
        const displayElement = document.getElementById(`amount-${categoryInfo.category}`);
        if (displayElement) {
            displayElement.innerText = categoryInfo.amountSold;
        }
    }
    // Redraw the pie chart to match the new numbers
    redrawPieChart();
});

// The server sends this smaller message when just ONE category changes.
serverConnection.on("SalesUpdated", function (categoryInfo) {
    // If we have this category in our memory, update it
    if (salesData[categoryInfo.category]) {
        salesData[categoryInfo.category].amountSold = categoryInfo.amountSold;
        salesData[categoryInfo.category].revenue = categoryInfo.revenue;
        
        // Update the text on the screen
        const displayElement = document.getElementById(`amount-${categoryInfo.category}`);
        if (displayElement) {
            displayElement.innerText = categoryInfo.amountSold;
        }
    }
    // Redraw the pie chart
    redrawPieChart();
});

// ── 8. Redraw the Chart ────────────────────────────────────────────────────────
// This function takes our `salesData` memory and feeds it to Highcharts.
function redrawPieChart() {
    const chartSlices = [];

    // Loop through each category to build a slice for the pie chart
    for (let i = 0; i < productCategories.length; i++) {
        let categoryName = productCategories[i];
        
        // Get the total money value (revenue) of this category, or 0 if it doesn't exist
        let totalRevenue = 0;
        if (salesData[categoryName]) {
            totalRevenue = salesData[categoryName].revenue;
        }

        chartSlices.push({
            name: categoryName,
            y: totalRevenue, // Highcharts uses 'y' for the size of the slice
            revenue: totalRevenue, // We use 'revenue' to show the dollar amount in the tooltip
            color: categoryColors[categoryName],
        });
    }

    // Add up the total revenue of all categories combined
    let grandTotal = 0;
    for (let i = 0; i < chartSlices.length; i++) {
        grandTotal += chartSlices[i].y;
    }

    // If the grand total is 0 (we sold nothing), we tell Highcharts to draw equal slices
    // just so the chart isn't empty, otherwise we convert the values to percentages.
    if (grandTotal === 0) {
        for (let i = 0; i < chartSlices.length; i++) {
            chartSlices[i].y = 1;
        }
    } else {
        for (let i = 0; i < chartSlices.length; i++) {
            chartSlices[i].y = (chartSlices[i].y / grandTotal) * 100;
        }
    }

    // Give the updated data to Highcharts and tell it to redraw instantly
    if (salesPieChart && salesPieChart.series[0]) {
        salesPieChart.series[0].setData(chartSlices, true);
    }
}

// ── 9. Setup Other Buttons ─────────────────────────────────────────────────────
// The Refresh button at the top
document.getElementById("refreshSalesBtn").addEventListener("click", function () {
    // Ask the C# server to send us a fresh "AllSalesData" message.
    serverConnection.invoke("RefreshSalesData").catch(function (error) {
        console.error("Refresh failed: " + error.toString());
    });
});

// ── 10. Start the Connection ───────────────────────────────────────────────────

serverConnection.onreconnecting(function () {
    updateConnectionStatusVisuals(false);
    console.log("Internet hiccup! Trying to reconnect...");
});

serverConnection.onreconnected(function () {
    updateConnectionStatusVisuals(true);
    console.log("Reconnected!");
    // Ask the server for fresh data since we might have missed updates while disconnected.
    serverConnection.invoke("RefreshSalesData").catch(console.error);
});

serverConnection.onclose(function () {
    updateConnectionStatusVisuals(false);
    console.log("Connection closed permanently.");
});

// Start the whole application
async function startApp() {
    // 1. Draw the empty chart and buttons first
    createEmptyPieChart();
    createInteractiveButtons();

    // 2. Try to connect to the C# server
    try {
        updateConnectionStatusVisuals(false);
        await serverConnection.start();
        console.log("Successfully connected to the server!");
        updateConnectionStatusVisuals(true);
    } catch (error) {
        console.error("Could not connect: " + error.toString());
        // Try again in 5 seconds if it failed
        setTimeout(startApp, 5000);
    }
}

// Boot up!
startApp();
