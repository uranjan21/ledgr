# The Complete End to End Flow

## Client onboarding and Document handaling

- Click on add client, Fill everysteps of the form. Data collected with this form should be stored properly in DB.
- Now As we move to Documents page, We should be able to track category wise which all documents are required for which clients.
- These documents client will be sharing through Whatsapp with their registered mobile number.
- Once the document is shared, one chronjob (which will be scheduled during automation implementation) will fetch all those documents, analyse whether these documents are correct (As per the checklist of documents we created during client onboarding)
- Once validated from checklist, whether all documents are correct or not or missing, the correct document should be uploaded to Our Documents Portal on app, Update the status on portal that these many documents are recieved and these many are still pending.
- User should analyse the status, Send an individual reminder to specific client to send those missing documents or send a bulk reminder to all the clients with missing documents at once.
- Again when the document is recieved same flow of chronjob of matching and validating, uploading and updating status.
- There should be proper space to keep the uploaded document, document should be labeled properly based on client name/id, purpose of the document, recieved date.
- Based on the service clients is onboarded for, some of the documents are required monthly, quartey, Annualy. this should be handeled carefully, with proper section to manage that and labelled properly to identify which document is for which timeline.
- There should be option to sort, filter, Query documents with title, context etc.
- Action on Document involves analyzing the document using AI, extracting relevant data in tabular and JSON format. Validate those extracted data using Human/user intervention, Provide Option to edit/modify and save. once validated, store that data in DB for future reference.
- Once the data is Properly labelled, handeled . user should be able to use those data to do the respective taks like filling gst and others.

## Filing Hub

- This Filling hub is mainly to track everything that CA needs to do for each client. It is categorised based on Service wise, Client Wise.
- Let's say for GST filling, CA should be able to see and track the list (for example : 10 clients needs to have GST filled, out of those 2 has sent all the documents, documents has been validated, only the Filling is remaining, portal link to navigate to Govt portal for filling, once filled send a confirmation mail and a bill which includes the payments that needs to be done to CA for filling these, 5 of those sent partial document, reminder sent to them to send all data/files, and because of lack of document the GST hasn't been filed yet. Deadline is approaching. 3 of them hasn't send any documents yet need to be reminded to send documents as there deadline is approaching).
- Similar to GST filing for all kinds of service the above mentioned label of tracking for each service, for each clients.
- To summarise Filling hub Gives a complete Overview of Clients Service, How much done, How much Pending, For who all it is Pending, Why is it Pending. If all done, thend send confirmation and Bill for the service done.

## Billings

- It should track the filling has been Succesfull for these users and bill has been generated (based on billling type Monthly, Quarterly, Annualy, or reccuring whichever selected earlier. also optional to add any additional cost)
- Once the Bill is generated track whether bill has been sent to client or not, i f not option to send them and if sent option to remind them.
- Let's say one Client has 5 services and 5 kinds of bills, CA should be able to track it here itself. and track as a consolidated amount how much that Client has to pay, How much paid, remaining and also option to send reminder for Payment.
- The bill should have a QR code or any such option to allow clients to pay.
- let's say the user paid by cash. then a option to update the portal mannualy about the payment.

---

## Other Features

### Paginations

- Implement Paginations across each list each table from backend API label. only 10 data (10 rows) should be available at one page.

### Export to Excel

- Implement Export to excel features for client data, user can export each client data individually in single exccel and multiple sheets within.
- User should be able to export all client data at once in a single excel file with multiple sheets.



---

## Problems

- Currently i see there is multiple place to track Filing status and Document recieved status and whether the Client has Paid or not/Billing status and this creates a problem which i confusing the user of the app that how and where is the on place that actually updates the status and tracks the status. Need to solve this problem by understanding the complete  architecture as well as the buisness use case of the application and fix this problem carefully, Update relevant documents, guides for it to avoid any confusion.
- Currently the App looks more like for those users who already know the capabilities of my app and login, starts working. What about those users who still don't know what this app is? and have heard about it from ads or friends or somewhere and opened the URL. they are not likely to signup from brief messages on login page until and unless they are 100 percent sure why they should Opt this app or pay for the service. there should be some place like landing page or whatever which opens and explains dynamically the Benefits and the problem that we solve. keep in mind that those users who are regular and already know about this app if they see that page everytime they opens the app then also it will be bad user experience. so think through this problem, plan how global companies like google meta and others will solve these kind of problems. implement ithe same here. 

