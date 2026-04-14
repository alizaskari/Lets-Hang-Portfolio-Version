# To connect to database with DBeaver

## You must do the following every time you start a new session

### Expose dokku postres service
```
ssh -T dokku@cse217.cse.lehigh.edu -- postgres:expose lets-hang
```

### Confirm the exposed port
```
ssh -T dokku@cse217.cse.lehigh.edu -- postgres:info lets-hang
```

### Look for a line like Exposed ports: 5432->XXX
### This means VM localhost port XXX maps to the DB.  

### Create an SSH tunnel to the exposed port
```
ssh -N -L 15433:127.0.0.1:XXX (lehigh_id)@cse217.cse.lehigh.edu
```

### Ensure DATABASE_URL is defined in .env


## On DBeaver

### Main tab

Host: localhost

Port: 15433

Database: lets_hang

Username: postgres

Password: [db password] (follows postgres: in DATABASE_URL in .env)

### SSL tab

SSL Mode: Disable


## Must always keep the SSH tunnel running while running locally and using DBeaver. This ensures database can be accessed locally