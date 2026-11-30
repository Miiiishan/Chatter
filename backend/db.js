
const mysql = require("mysql2");


const db = mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    port: 3306,
    ssl: false,
    authPlugins: {
        mysql_clear_password: undefined
    },
    allowPublicKeyRetrieval: true
});


db.connect((err) => {
    if (err) {
        console.error("MySQL connection failed:", err.message);
        return;
    }

    console.log("Connected to Chatter MySQL database!");
});

module.exports = db;
