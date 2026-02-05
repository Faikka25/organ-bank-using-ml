import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, classification_report
import joblib
import os

class ModelTrainer:
    def __init__(self):
        self.model = None
        
    def load_and_preprocess_data(self, csv_path):
        """Load and preprocess the organ transplant data"""
        try:
            df = pd.read_csv(csv_path)
            print(f"📊 Loaded {len(df)} records from dataset")
            
            # Filter only successful matches
            df = df[df['Match_Result'] == 'Yes']
            df = df[df['Transplant_Outcome'] != 'Not Done']
            
            print(f"📈 Using {len(df)} transplant records for training")
            
            return df
            
        except Exception as e:
            print(f"❌ Error loading data: {e}")
            return None
    
    def train_compatibility_model(self, df):
        """Train a model to predict transplant success"""
        try:
            # Feature engineering
            features = []
            labels = []
            
            for _, row in df.iterrows():
                # Basic features
                feature = [
                    row['Donor_Age'],
                    self.encode_blood_group(row['Donor_BloodGroup']),
                    row['Recipient_Age'], 
                    self.encode_blood_group(row['Recipient_BloodGroup']),
                    self.encode_organ_type(row['Organ_Type']),
                    self.encode_urgency(row['Urgency_Level']),
                    row['Compatibility_Score'],
                    self.calculate_hla_similarity(row['Donor_HLA'], row['Recipient_HLA']),
                    abs(row['Donor_Age'] - row['Recipient_Age'])
                ]
                
                features.append(feature)
                labels.append(1 if row['Transplant_Outcome'] == 'Success' else 0)
            
            # Convert to numpy arrays
            X = np.array(features)
            y = np.array(labels)
            
            print(f"🎯 Training data: {X.shape[0]} samples, {X.shape[1]} features")
            print(f"📊 Class distribution: {sum(y)} successes, {len(y)-sum(y)} failures")
            
            # Split data
            X_train, X_test, y_train, y_test = train_test_split(
                X, y, test_size=0.2, random_state=42, stratify=y
            )
            
            # Train Random Forest model
            self.model = RandomForestClassifier(
                n_estimators=100,
                max_depth=10,
                random_state=42
            )
            
            self.model.fit(X_train, y_train)
            
            # Evaluate model
            y_pred = self.model.predict(X_test)
            accuracy = accuracy_score(y_test, y_pred)
            
            print(f"✅ Model trained successfully!")
            print(f"📈 Accuracy: {accuracy:.3f}")
            print("\n📋 Classification Report:")
            print(classification_report(y_test, y_pred))
            
            return accuracy
            
        except Exception as e:
            print(f"❌ Error training model: {e}")
            return None
    
    def encode_blood_group(self, bg):
        """Encode blood groups numerically"""
        encoding = {'A': 0, 'B': 1, 'AB': 2, 'O': 3}
        return encoding.get(bg, 0)
    
    def encode_organ_type(self, organ):
        """Encode organ types numerically"""
        encoding = {'Liver': 0, 'Kidney': 1, 'Heart': 2, 'Lung': 3}
        return encoding.get(organ, 0)
    
    def encode_urgency(self, urgency):
        """Encode urgency levels numerically"""
        encoding = {'Low': 0, 'Medium': 1, 'High': 2}
        return encoding.get(urgency, 1)
    
    def calculate_hla_similarity(self, donor_hla, recipient_hla):
        """Calculate HLA similarity score"""
        try:
            donor_antigens = set([h.strip() for h in donor_hla.split(',')])
            recipient_antigens = set([h.strip() for h in recipient_hla.split(',')])
            
            if not donor_antigens or not recipient_antigens:
                return 0.0
                
            matches = donor_antigens.intersection(recipient_antigens)
            similarity = len(matches) / max(len(donor_antigens), len(recipient_antigens))
            
            return similarity
            
        except:
            return 0.0
    
    def save_model(self, filepath):
        """Save trained model"""
        if self.model:
            joblib.dump(self.model, filepath)
            print(f"💾 Model saved to {filepath}")
        else:
            print("❌ No model to save")
    
    def load_model(self, filepath):
        """Load trained model"""
        try:
            self.model = joblib.load(filepath)
            print(f"📂 Model loaded from {filepath}")
            return True
        except Exception as e:
            print(f"❌ Error loading model: {e}")
            return False

# Training execution
if __name__ == '__main__':
    trainer = ModelTrainer()
    
    # Update this path to your CSV file location
    csv_path = '../Synthetic_Organ_Transplant.csv'  # Adjust path as needed
    
    print("🧠 Starting Organ Transplant ML Model Training...")
    print("=" * 50)
    
    df = trainer.load_and_preprocess_data(csv_path)
    
    if df is not None:
        accuracy = trainer.train_compatibility_model(df)
        
        if accuracy:
            # Save the model
            trainer.save_model('organ_matching_model.joblib')
            print(f"🎉 Training completed! Model accuracy: {accuracy:.3f}")
        else:
            print("❌ Training failed")
    else:
        print("❌ Could not load data for training")
        
    print("=" * 50)