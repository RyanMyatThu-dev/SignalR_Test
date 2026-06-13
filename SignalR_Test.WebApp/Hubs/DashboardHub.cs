using Microsoft.AspNetCore.SignalR;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace SignalR_Test.WebApp.Hubs
{
    // A Hub is a special class in SignalR that manages connections between the server and the web browsers.
    // The "DashboardHub" will handle all messages for our pie chart.
    public class DashboardHub : Hub
    {
        // 1. Define the names of the product categories we want to track.
        private static readonly string[] ProductCategories = { "Electronics", "Clothing", "Books", "Toys", "Food" };
        
        // 2. We use a Dictionary to store fake fixed prices for each product so we don't need a database.
        // Think of a Dictionary as a list of words and definitions. Here, the word is the product category, and the definition is its price.
        private static readonly Dictionary<string, decimal> PricePerItem = new Dictionary<string, decimal>()
        {
            { "Electronics", 300m },   // m stands for 'money' or 'decimal' type in C#
            { "Clothing", 50m },
            { "Books", 20m },
            { "Toys", 40m },
            { "Food", 15m }
        };

        // 3. We store how many items of each category we have sold.
        // We use "ConcurrentDictionary" because many users might click buttons at the exact same time.
        private static readonly ConcurrentDictionary<string, int> ItemsSold = new ConcurrentDictionary<string, int>(
            new Dictionary<string, int>
            {
                { "Electronics", 10 },
                { "Clothing", 25 },
                { "Books", 50 },
                { "Toys", 30 },
                { "Food", 100 }
            }
        );

        // 4. This method runs automatically when a user opens the website and connects to the server.
        public override async Task OnConnectedAsync()
        {
            await base.OnConnectedAsync();
            
            // As soon as they connect, send them the current sales data so they can see the pie chart immediately.
            await SendSalesDataToClientsAsync(Clients.Caller);
        }

        // 5. This method can be called by the web browser if the user clicks a "Refresh" button.
        public async Task RefreshSalesData()
        {
            // Send the current data just to the person who clicked refresh.
            await SendSalesDataToClientsAsync(Clients.Caller);
        }

        // 6. This method is called by the web browser when a user clicks the "+" or "-" buttons.
        public async Task UpdateSales(string categoryName, int newTotalItemsSold)
        {
            // Make sure the category actually exists in our list before we try to change it.
            if (ItemsSold.ContainsKey(categoryName))
            {
                // Update the amount saved in the server's memory.
                ItemsSold[categoryName] = newTotalItemsSold;
                
                // Calculate how much revenue this specific category has made (Items Sold * Price)
                decimal newTotalRevenue = PricePerItem[categoryName] * newTotalItemsSold;

                // Tell ALL connected web browsers that this specific category changed.
                // This makes the numbers update in real-time for everyone!
                await Clients.All.SendAsync("SalesUpdated", new
                {
                    Category = categoryName,
                    AmountSold = newTotalItemsSold,
                    Revenue = newTotalRevenue
                });
                
                // To be extra safe, send the whole pie chart data again to everyone so everything stays in sync.
                await SendSalesDataToClientsAsync(Clients.All);
            }
        }
        
        // 7. A helper method to gather all the current sales data and send it.
        private async Task SendSalesDataToClientsAsync(IClientProxy clientsToReceiveData)
        {
            // Create an empty list to hold our sales data
            var currentSalesData = new List<object>();

            // Loop through every category in our list
            foreach (string category in ProductCategories)
            {
                int amountSold = ItemsSold[category];
                decimal currentPrice = PricePerItem[category];
                decimal totalRevenue = amountSold * currentPrice;

                // Add the details of this category to our list
                currentSalesData.Add(new
                {
                    Category = category,
                    AmountSold = amountSold,
                    Revenue = totalRevenue
                });
            }

            // Send the entire list to the browsers under the message name "AllSalesData"
            await clientsToReceiveData.SendAsync("AllSalesData", new { sales = currentSalesData });
        }
    }
}
