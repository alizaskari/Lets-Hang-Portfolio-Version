# Let's Hang

## README for Let's Hang

### Project description: 
“Let’s Hang!” is a smart scheduling and social planning web application that integrates users’ Google Calendar to help friends easily find shared availability. Users can suggest an activity, such as brunch or movie night, and Let’s Hang! would recommend the best possible time for a group to plan this activity. Another feature of this app could be to use a user’s location to find nearby meeting spots during a shared time opening or movie times that could fit with a group’s schedules. If you need help brainstorming a fun date with your friends, we will also have a recommender system that caters to your interests. From a list of activities including movie nights or arts and crafts, we will suggest the most trendy movies or nearby creative stores, so you can save yourself some headache.

### Team members: 
Aliza Askari ala326@lehigh.edu
Trang Tran tmt227@lehigh.edu
Margot Germack mjg526@lehigh.edu 

### Link to Google Drive shared folder containing project artifacts: 
https://drive.google.com/drive/folders/1wRXG1NPRRq0M1ZqjV6CuXxY1L-N6z1En 


### Current MVP goals:
* As a user, I want to suggest activities with the rest of my friend group so I can propose a hang out session.
* As a user, I want to be able to add and delete events so I can tailor my schedule how I like it.
* As a user, I want to view other friends’ calendars and schedules so I can identify when they are free.
* As a user, I want to accept and decline events so I can solidify or decline plans.
* As a user, I want to be notified of upcoming activities so I can prepare accordingly.
* As an admin, I want to be able to delete events so I can properly modify the platform
* As a power user, I want to be able to consistenly schedule events with a large group of people so I can create hang outs in a large scale


### Run movie recommender:
touch .env #fill in provided credentials in this file

Set up reccommder system:
- Make a virtual env in rec_sys/
```
python -m venv venv_rec_sys
```

- Activate venv_rec_sys before running
```
source venv_rec_sys/bin/activate
```

- Install packages in requirements.txt
```
pip install -r requirements.txt
```
### To run locally:

```
PORT=5050 node server.js
```

### To push to dokku:

```
git add (...)
git commit (...)
git push dokku main //deploy to dokku - this won't push to github repo
git push //push to github repo
```
